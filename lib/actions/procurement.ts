"use server";

// Procurement writes. Each action re-reads the session and active clinic itself, validates its
// input, and lets the database (RLS + triggers + stock functions) have the final say.

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireClinic } from "@/lib/session";
import { isUuid, type PoState, type Product, type PurchaseOrder, type ReceivedLine, type Supplier } from "@/lib/procurement";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_QTY = 1_000_000;
const MAX_CENTS = 100_000_000;
const isQty = (n: number, min = 1) => Number.isInteger(n) && n >= min && n <= MAX_QTY;
const isCents = (n: number) => Number.isInteger(n) && n >= 0 && n <= MAX_CENTS;

/* ---------- Suppliers and products ---------- */

export async function saveSupplier(s: Supplier | (Omit<Supplier, "id"> & { id: null })): Promise<Result<{ id: string }>> {
  const { activeClinic } = await requireClinic();
  const name = s.name.trim();
  const email = s.email.trim();
  if (s.id !== null && !isUuid(s.id)) return fail("That supplier doesn't exist.");
  if (!name || name.length > 120) return fail("Enter a supplier name (up to 120 characters).");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address, or leave it blank.");
  if (!Number.isInteger(s.leadTimeDays) || s.leadTimeDays < 0 || s.leadTimeDays > 180) return fail("Lead time must be 0 to 180 days.");

  const row = {
    name,
    contact_name: s.contactName.trim().slice(0, 120),
    email: email.slice(0, 200),
    phone: s.phone.trim().slice(0, 60),
    lead_time_days: s.leadTimeDays,
    notes: s.notes.trim().slice(0, 2000),
    active: s.active,
  };
  const supabase = await createClient();
  const { data, error } =
    s.id === null
      ? await supabase.from("suppliers").insert({ ...row, clinic_id: activeClinic.id }).select("id").single()
      : await supabase.from("suppliers").update(row).eq("id", s.id).eq("clinic_id", activeClinic.id).select("id").maybeSingle();
  if (error) return fail(dbMessage(error, "Couldn't save the supplier.", { unique: `There's already a supplier called “${name}”.` }));
  if (!data) return fail("That supplier doesn't exist.");
  refresh();
  return { ok: true, id: data.id };
}

export async function saveProduct(p: Product | (Omit<Product, "id"> & { id: null })): Promise<Result<{ id: string }>> {
  const { activeClinic } = await requireClinic();
  const sku = p.sku.trim();
  const name = p.name.trim();
  const unit = p.unit.trim();
  if (p.id !== null && !isUuid(p.id)) return fail("That product doesn't exist.");
  if (!sku || sku.length > 40) return fail("Enter a SKU (up to 40 characters).");
  if (!name || name.length > 200) return fail("Enter a product name (up to 200 characters).");
  if (!unit || unit.length > 30) return fail("Enter the unit it's counted in, such as tablet or vial.");
  if (p.defaultSupplierId !== null && !isUuid(p.defaultSupplierId)) return fail("Choose a valid supplier.");
  if (!isCents(p.unitCostCents)) return fail("Enter a valid unit cost.");
  if (!isQty(p.reorderPoint, 0)) return fail("The reorder point must be a whole number of 0 or more.");
  if (!isQty(p.reorderQuantity, 0)) return fail("The minimum order must be a whole number of 0 or more.");

  const row = {
    sku,
    name,
    unit,
    category: p.category.trim().slice(0, 60),
    default_supplier_id: p.defaultSupplierId,
    unit_cost_cents: p.unitCostCents,
    reorder_point: p.reorderPoint,
    reorder_quantity: p.reorderQuantity,
    tracks_expiry: p.tracksExpiry,
    active: p.active,
  };
  const supabase = await createClient();
  const { data, error } =
    p.id === null
      ? await supabase.from("products").insert({ ...row, clinic_id: activeClinic.id }).select("id").single()
      : await supabase.from("products").update(row).eq("id", p.id).eq("clinic_id", activeClinic.id).select("id").maybeSingle();
  if (error)
    return fail(
      dbMessage(error, "Couldn't save the product.", {
        unique: `SKU ${sku} is already used by another product.`,
        foreignKey: "Choose a supplier from this clinic.",
      }),
    );
  if (!data) return fail("That product doesn't exist.");
  refresh();
  return { ok: true, id: data.id };
}

/* ---------- Purchase orders ---------- */

/** Saves a draft (creating it if `order.id` is null). With `approve`, also approves it in the same transaction. */
export async function saveOrder(order: PurchaseOrder, approve: boolean): Promise<Result<{ id: string; number: string }>> {
  const { activeClinic } = await requireClinic();
  if (order.id !== null && !isUuid(order.id)) return fail("That purchase order doesn't exist.");
  if (!isUuid(order.supplierId)) return fail("Choose a supplier.");
  if (!ISO_DATE.test(order.orderDate)) return fail("Enter a valid order date.");
  if (order.expectedDate !== null && !ISO_DATE.test(order.expectedDate)) return fail("Enter a valid expected delivery date.");
  if (order.expectedDate !== null && order.expectedDate < order.orderDate) return fail("Expected delivery can't be before the order date.");
  if (order.notes.length > 2000) return fail("Notes are limited to 2,000 characters.");
  if (order.lines.length > 200) return fail("An order can have up to 200 lines.");
  for (const l of order.lines) {
    if (!isUuid(l.productId)) return fail("Choose a product for every line.");
    if (!isQty(l.quantity)) return fail("Quantities must be whole numbers of 1 or more.");
    if (!isCents(l.unitCostCents)) return fail("Enter a valid unit cost.");
  }
  if (approve && order.lines.length === 0) return fail("Add at least one product before approving.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("save_purchase_order", {
      payload: {
        id: order.id,
        clinic_id: activeClinic.id,
        supplier_id: order.supplierId,
        order_date: order.orderDate,
        expected_date: order.expectedDate,
        notes: order.notes.trim(),
        approve,
        lines: order.lines.map((l) => ({ product_id: l.productId, quantity: l.quantity, unit_cost_cents: l.unitCostCents })),
      },
    })
    .single<{ po_id: string; po_number: string }>();
  if (error) return fail(dbMessage(error, "Couldn't save the purchase order.", { foreignKey: "Choose a supplier and products from this clinic." }));

  refresh();
  return { ok: true, id: data.po_id, number: data.po_number };
}

const transitions: Record<string, PoState[]> = {
  approved: ["draft"],
  draft: ["approved"],
  sent: ["approved"],
  cancelled: ["draft", "approved", "sent"],
};

/** Moves an order to `to`. `from` is the state the user saw, so a stale screen can't skip a step. */
export async function setOrderState(id: string, from: PoState, to: "approved" | "draft" | "sent" | "cancelled"): Promise<Result> {
  const { activeClinic } = await requireClinic();
  if (!isUuid(id)) return fail("That purchase order doesn't exist.");
  if (!transitions[to]?.includes(from)) return fail("That step isn't available for this order.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_orders")
    .update({ state: to })
    .eq("id", id)
    .eq("clinic_id", activeClinic.id)
    .eq("state", from)
    .select("id");
  if (error) return fail(dbMessage(error, "Couldn't update the purchase order."));
  if (!data?.length) return fail("Someone else changed this order. Reload the page to see its current status.");
  refresh();
  return { ok: true };
}

export async function deleteDraftOrder(id: string): Promise<Result> {
  const { activeClinic } = await requireClinic();
  if (!isUuid(id)) return fail("That purchase order doesn't exist.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("purchase_orders").delete().eq("id", id).eq("clinic_id", activeClinic.id).eq("state", "draft").select("id");
  if (error) return fail(dbMessage(error, "Couldn't delete the draft."));
  if (!data?.length) return fail("Only drafts can be deleted.");
  refresh();
  return { ok: true };
}

/** Books a delivery into stock and marks the order received. */
export async function receiveOrder(id: string, lines: ReceivedLine[]): Promise<Result> {
  await requireClinic();
  if (!isUuid(id)) return fail("That purchase order doesn't exist.");
  for (const l of lines) {
    if (!isUuid(l.lineId)) return fail("Reload the page and try again.");
    if (!isQty(l.quantity, 0)) return fail("Received quantities must be whole numbers of 0 or more.");
    if (l.quantity > 0 && !l.batchNo.trim()) return fail("Enter a batch number for everything that arrived.");
    if (l.expiryDate !== null && !ISO_DATE.test(l.expiryDate)) return fail("Enter valid expiry dates.");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("receive_purchase_order", {
    p_po_id: id,
    p_lines: lines.map((l) => ({ line_id: l.lineId, quantity: l.quantity, batch_no: l.batchNo.trim(), expiry_date: l.expiryDate })),
  });
  if (error) return fail(dbMessage(error, "Couldn't receive the delivery."));
  refresh();
  return { ok: true };
}

/** One draft per supplier from the Suggested reorders page, all in one transaction. Costs come from the catalogue. */
export async function createReorderDrafts(
  groups: { supplierId: string; lines: { productId: string; quantity: number }[] }[],
): Promise<Result<{ orders: { id: string; number: string }[] }>> {
  const { activeClinic } = await requireClinic();
  if (!groups.length) return fail("Select at least one product.");
  if (groups.length > 50) return fail("Create up to 50 orders at a time.");
  const productIds = new Set<string>();
  for (const g of groups) {
    if (!isUuid(g.supplierId)) return fail("Choose a supplier for every selected product.");
    if (!g.lines.length) return fail("Each order needs at least one product.");
    for (const l of g.lines) {
      if (!isUuid(l.productId)) return fail("Reload the page and try again.");
      if (!isQty(l.quantity)) return fail("Quantities must be whole numbers of 1 or more.");
      productIds.add(l.productId);
    }
  }

  const supabase = await createClient();
  const { data: costs, error: costError } = await supabase
    .from("products")
    .select("id, unit_cost_cents")
    .eq("clinic_id", activeClinic.id)
    .in("id", [...productIds]);
  if (costError) return fail(dbMessage(costError, "Couldn't create the orders."));
  const cost = new Map((costs ?? []).map((c) => [c.id as string, c.unit_cost_cents as number]));
  if (cost.size !== productIds.size) return fail("Some of those products are no longer in this clinic's catalogue. Reload the page.");

  const { data, error } = await supabase.rpc("create_purchase_orders", {
    orders: groups.map((g) => ({
      clinic_id: activeClinic.id,
      supplier_id: g.supplierId,
      notes: "Created from suggested reorders",
      lines: g.lines.map((l) => ({ product_id: l.productId, quantity: l.quantity, unit_cost_cents: cost.get(l.productId) })),
    })),
  });
  if (error) return fail(dbMessage(error, "Couldn't create the orders.", { foreignKey: "Choose suppliers from this clinic." }));
  refresh();
  return { ok: true, orders: ((data ?? []) as { po_id: string; po_number: string }[]).map((o) => ({ id: o.po_id, number: o.po_number })) };
}

/* ---------- Stock ---------- */

/** Dispenses in-date stock, earliest expiry first. The database refuses if there isn't enough. */
export async function dispenseStock(productId: string, quantity: number, note: string): Promise<Result> {
  await requireClinic();
  if (!isUuid(productId)) return fail("That product doesn't exist.");
  if (!isQty(quantity)) return fail("Enter a quantity of 1 or more.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("dispense_stock", { p_product_id: productId, p_quantity: quantity, p_note: note.trim().slice(0, 500) });
  if (error) return fail(dbMessage(error, "Couldn't record the dispensing."));
  refresh();
  return { ok: true };
}

/** Adds stock that didn't come from a purchase order: opening balances, stock found in a count. */
export async function addStock(input: {
  productId: string;
  batchNo: string;
  expiryDate: string | null;
  quantity: number;
  unitCostCents: number;
  reason: string;
}): Promise<Result> {
  await requireClinic();
  if (!isUuid(input.productId)) return fail("That product doesn't exist.");
  if (!input.batchNo.trim()) return fail("Enter the batch number.");
  if (input.expiryDate !== null && !ISO_DATE.test(input.expiryDate)) return fail("Enter a valid expiry date.");
  if (!isQty(input.quantity)) return fail("Enter a quantity of 1 or more.");
  if (!isCents(input.unitCostCents)) return fail("Enter a valid unit cost.");
  if (input.reason.trim().length < 3) return fail("Give a reason for adding stock outside a purchase order.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_stock", {
    p_product_id: input.productId,
    p_batch_no: input.batchNo.trim(),
    p_expiry: input.expiryDate,
    p_quantity: input.quantity,
    p_unit_cost_cents: input.unitCostCents,
    p_reason: input.reason.trim(),
  });
  if (error) return fail(dbMessage(error, "Couldn't add the stock."));
  refresh();
  return { ok: true };
}

/** Corrects a batch after a count, or writes off damaged or expired stock. */
export async function adjustBatch(input: { batchId: string; delta: number; kind: "adjustment" | "write_off"; reason: string }): Promise<Result> {
  await requireClinic();
  if (!isUuid(input.batchId)) return fail("That batch doesn't exist.");
  if (!Number.isInteger(input.delta) || input.delta === 0 || Math.abs(input.delta) > MAX_QTY) return fail("Enter a change other than zero.");
  if (input.kind !== "adjustment" && input.kind !== "write_off") return fail("Choose a type of change.");
  if (input.kind === "write_off" && input.delta > 0) return fail("A write-off removes stock.");
  if (input.reason.trim().length < 3) return fail("Give a reason for this change.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock_batch", {
    p_batch_id: input.batchId,
    p_delta: input.delta,
    p_kind: input.kind,
    p_reason: input.reason.trim(),
  });
  if (error) return fail(dbMessage(error, "Couldn't update the batch."));
  refresh();
  return { ok: true };
}

/* ---------- helpers ---------- */

function fail(error: string) {
  return { ok: false as const, error };
}

/** Our own `raise exception` messages are written for staff; anything else gets a specific or generic line. */
function dbMessage(e: { code?: string; message: string }, fallback: string, known: { unique?: string; foreignKey?: string } = {}) {
  if (e.code === "P0001" || e.code === "P0002") return e.message;
  if (e.code === "23505" && known.unique) return known.unique;
  if (e.code === "23503" && known.foreignKey) return known.foreignKey;
  if (e.code === "42501") return "You don't have permission to do that at this clinic.";
  console.error(fallback, e);
  return fallback;
}
