// Procurement reads from Supabase, always scoped to the signed-in user's active clinic.
// Server-only (uses the cookie-bound Supabase client). RLS enforces the same scoping in the
// database, so the clinic filter here is for correctness, not security.

import { createClient } from "@/lib/supabase/server";
import { requireClinic } from "@/lib/session";
import {
  newKey,
  todayISO,
  type Batch,
  type PoHistory,
  type PoRow,
  type PoState,
  type Product,
  type ProductRef,
  type PurchaseOrder,
  type ReorderSuggestion,
  type StockLevel,
  type Supplier,
  type SupplierRef,
} from "@/lib/procurement";

const PAGE = 1000; // PostgREST's default max rows per request.

type Client = Awaited<ReturnType<typeof createClient>>;

/** Reads every page of a query. `build` must apply a stable order. */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, what: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(`Couldn't load ${what}: ${error.message}`);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

/* ---------- Raw row shapes ---------- */

type SupplierRaw = {
  id: string;
  name: string;
  contact_name: string;
  email: string;
  phone: string;
  lead_time_days: number;
  notes: string;
  active: boolean;
};
const SUPPLIER_COLUMNS = "id, name, contact_name, email, phone, lead_time_days, notes, active";

type ProductRaw = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  category: string;
  default_supplier_id: string | null;
  unit_cost_cents: number;
  reorder_point: number;
  reorder_quantity: number;
  tracks_expiry: boolean;
  active: boolean;
};
const PRODUCT_COLUMNS = "id, sku, name, unit, category, default_supplier_id, unit_cost_cents, reorder_point, reorder_quantity, tracks_expiry, active";

type LevelRaw = Omit<ProductRaw, "id"> & {
  product_id: string;
  on_hand: number;
  expired_quantity: number;
  next_expiry: string | null;
  stock_value_cents: number | string;
  dispensed_30d: number;
  on_order: number;
  in_draft: number;
};

type BatchRaw = { id: string; product_id: string; batch_no: string; expiry_date: string | null; quantity: number; received_on: string };

type SuggestionRaw = {
  product_id: string;
  sku: string;
  name: string;
  unit: string;
  default_supplier_id: string | null;
  unit_cost_cents: number;
  on_hand: number;
  on_order: number;
  in_draft: number;
  reorder_point: number;
  reorder_quantity: number;
  dispensed_30d: number;
  daily_use: number | string;
  lead_days: number;
  days_of_cover: number | null;
  below_reorder_point: boolean;
  runs_out_before_delivery: boolean;
  suggested_quantity: number;
};

type OrderRaw = {
  id: string;
  number: string;
  supplier_id: string;
  state: PoState;
  order_date: string;
  expected_date: string | null;
  notes: string;
  created_by: string | null;
  created_at: string;
  approved_by: string | null;
  approved_at: string | null;
  sent_at: string | null;
  received_by: string | null;
  received_at: string | null;
  cancelled_at: string | null;
  suppliers: { name: string } | null;
  purchase_order_lines: { id: string; position: number; product_id: string; quantity: number; unit_cost_cents: number; received_quantity: number | null }[];
};

/* ---------- Mapping ---------- */

const toSupplier = (s: SupplierRaw): Supplier => ({
  id: s.id,
  name: s.name,
  contactName: s.contact_name,
  email: s.email,
  phone: s.phone,
  leadTimeDays: s.lead_time_days,
  notes: s.notes,
  active: s.active,
});

const toSupplierRef = (s: Pick<SupplierRaw, "id" | "name" | "active" | "lead_time_days">): SupplierRef => ({
  id: s.id,
  name: s.name,
  active: s.active,
  leadTimeDays: s.lead_time_days,
});

const toProduct = (p: ProductRaw): Product => ({
  id: p.id,
  sku: p.sku,
  name: p.name,
  unit: p.unit,
  category: p.category,
  defaultSupplierId: p.default_supplier_id,
  unitCostCents: p.unit_cost_cents,
  reorderPoint: p.reorder_point,
  reorderQuantity: p.reorder_quantity,
  tracksExpiry: p.tracks_expiry,
  active: p.active,
});

const toProductRef = ({ id, sku, name, unit, unitCostCents, defaultSupplierId, tracksExpiry, active }: Product): ProductRef => ({
  id,
  sku,
  name,
  unit,
  unitCostCents,
  defaultSupplierId,
  tracksExpiry,
  active,
});

/* ---------- Shared lookups ---------- */

async function supplierRefs(supabase: Client, clinicId: string): Promise<SupplierRef[]> {
  const rows = await fetchAll<Pick<SupplierRaw, "id" | "name" | "active" | "lead_time_days">>(
    (from, to) => supabase.from("suppliers").select("id, name, active, lead_time_days").eq("clinic_id", clinicId).order("name").order("id").range(from, to),
    "suppliers",
  );
  return rows.map(toSupplierRef);
}

async function products(supabase: Client, clinicId: string): Promise<Product[]> {
  const rows = await fetchAll<ProductRaw>(
    (from, to) => supabase.from("products").select(PRODUCT_COLUMNS).eq("clinic_id", clinicId).order("name").order("id").range(from, to),
    "products",
  );
  return rows.map(toProduct);
}

/* ---------- Inventory ---------- */

/** Stock levels for every active product (and inactive ones still holding stock), with their batches. */
export async function getInventory() {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const [levels, batches, suppliers] = await Promise.all([
    fetchAll<LevelRaw>(
      (from, to) =>
        supabase
          .from("inventory_levels")
          .select(
            "product_id, sku, name, unit, category, default_supplier_id, unit_cost_cents, reorder_point, reorder_quantity, tracks_expiry, active," +
              " on_hand, expired_quantity, next_expiry, stock_value_cents, dispensed_30d, on_order, in_draft",
          )
          .eq("clinic_id", activeClinic.id)
          .order("name")
          .order("product_id")
          .range(from, to),
      "stock levels",
    ),
    fetchAll<BatchRaw>(
      (from, to) =>
        supabase
          .from("stock_batches")
          .select("id, product_id, batch_no, expiry_date, quantity, received_on")
          .eq("clinic_id", activeClinic.id)
          .gt("quantity", 0)
          .order("expiry_date", { ascending: true, nullsFirst: false })
          .order("id")
          .range(from, to),
      "stock batches",
    ),
    supplierRefs(supabase, activeClinic.id),
  ]);

  const batchesByProduct = new Map<string, Batch[]>();
  for (const b of batches) {
    const list = batchesByProduct.get(b.product_id) ?? [];
    list.push({ id: b.id, productId: b.product_id, batchNo: b.batch_no, expiryDate: b.expiry_date, quantity: b.quantity, receivedOn: b.received_on });
    batchesByProduct.set(b.product_id, list);
  }

  const rows: StockLevel[] = levels
    .filter((l) => l.active || l.on_hand > 0 || l.expired_quantity > 0)
    .map((l) => ({
      product: toProduct({ ...l, id: l.product_id }),
      onHand: l.on_hand,
      expiredQuantity: l.expired_quantity,
      nextExpiry: l.next_expiry,
      stockValueCents: Number(l.stock_value_cents),
      dispensed30d: l.dispensed_30d,
      onOrder: l.on_order,
      inDraft: l.in_draft,
      batches: batchesByProduct.get(l.product_id) ?? [],
    }));

  return { rows, suppliers, today: todayISO(), clinicName: activeClinic.name };
}

/* ---------- Reorder suggestions ---------- */

export async function getReorderSuggestions() {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const [rows, suppliers] = await Promise.all([
    fetchAll<SuggestionRaw>(
      (from, to) =>
        supabase
          .from("reorder_suggestions")
          .select(
            "product_id, sku, name, unit, default_supplier_id, unit_cost_cents, on_hand, on_order, in_draft, reorder_point, reorder_quantity," +
              " dispensed_30d, daily_use, lead_days, days_of_cover, below_reorder_point, runs_out_before_delivery, suggested_quantity",
          )
          .eq("clinic_id", activeClinic.id)
          .order("name")
          .order("product_id")
          .range(from, to),
      "reorder suggestions",
    ),
    supplierRefs(supabase, activeClinic.id),
  ]);

  const suggestions = rows.map(
    (r): ReorderSuggestion => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      unit: r.unit,
      defaultSupplierId: r.default_supplier_id,
      unitCostCents: r.unit_cost_cents,
      onHand: r.on_hand,
      onOrder: r.on_order,
      inDraft: r.in_draft,
      reorderPoint: r.reorder_point,
      reorderQuantity: r.reorder_quantity,
      dispensed30d: r.dispensed_30d,
      dailyUse: Number(r.daily_use),
      leadDays: r.lead_days,
      daysOfCover: r.days_of_cover,
      belowReorderPoint: r.below_reorder_point,
      runsOutBeforeDelivery: r.runs_out_before_delivery,
      suggestedQuantity: r.suggested_quantity,
    }),
  );
  return { suggestions, suppliers: suppliers.filter((s) => s.active), clinicName: activeClinic.name };
}

/* ---------- Purchase orders ---------- */

const ORDER_COLUMNS =
  "id, number, supplier_id, state, order_date, expected_date, notes, created_by, created_at, approved_by, approved_at, sent_at, received_by, received_at, cancelled_at," +
  " suppliers (name)," +
  " purchase_order_lines (id, position, product_id, quantity, unit_cost_cents, received_quantity)";

export async function listOrders(): Promise<{ rows: PoRow[]; clinicName: string; today: string }> {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const raw = await fetchAll<OrderRaw>(
    (from, to) =>
      supabase
        .from("purchase_orders")
        .select(ORDER_COLUMNS)
        .eq("clinic_id", activeClinic.id)
        .order("order_date", { ascending: false })
        .order("number", { ascending: false })
        .range(from, to),
    "purchase orders",
  );
  const rows = raw.map(
    (o): PoRow => ({
      id: o.id,
      number: o.number,
      supplierId: o.supplier_id,
      supplierName: o.suppliers?.name ?? "Unknown supplier",
      state: o.state,
      orderDate: o.order_date,
      expectedDate: o.expected_date,
      lineCount: o.purchase_order_lines.length,
      units: o.purchase_order_lines.reduce((s, l) => s + l.quantity, 0),
      totalCents: o.purchase_order_lines.reduce((s, l) => s + l.quantity * l.unit_cost_cents, 0),
    }),
  );
  return { rows, clinicName: activeClinic.name, today: todayISO() };
}

/** One order with its lines, history and the catalogue to edit it with, or null if it isn't in the active clinic. */
export async function getOrder(id: string) {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const [{ data, error }, catalogue, suppliers] = await Promise.all([
    supabase.from("purchase_orders").select(ORDER_COLUMNS).eq("clinic_id", activeClinic.id).eq("id", id).maybeSingle(),
    products(supabase, activeClinic.id),
    supplierRefs(supabase, activeClinic.id),
  ]);
  if (error) throw new Error(`Couldn't load the purchase order: ${error.message}`);
  if (!data) return null;
  const o = data as unknown as OrderRaw;

  const people = [o.created_by, o.approved_by, o.received_by].filter((x): x is string => !!x);
  const names = new Map<string, string>();
  if (people.length) {
    const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", people);
    for (const p of profiles ?? []) names.set(p.id, p.full_name?.trim() || "Unnamed staff member");
  }
  const who = (uid: string | null) => (uid ? (names.get(uid) ?? "Former staff member") : null);

  const order: PurchaseOrder = {
    id: o.id,
    number: o.number,
    supplierId: o.supplier_id,
    state: o.state,
    orderDate: o.order_date,
    expectedDate: o.expected_date,
    notes: o.notes,
    lines: [...o.purchase_order_lines]
      .sort((a, b) => a.position - b.position)
      .map((l) => ({ key: newKey("pl"), id: l.id, productId: l.product_id, quantity: l.quantity, unitCostCents: l.unit_cost_cents, receivedQuantity: l.received_quantity })),
  };
  const history: PoHistory = {
    createdBy: who(o.created_by),
    createdAt: o.created_at,
    approvedBy: who(o.approved_by),
    approvedAt: o.approved_at,
    sentAt: o.sent_at,
    receivedBy: who(o.received_by),
    receivedAt: o.received_at,
    cancelledAt: o.cancelled_at,
  };
  return {
    order,
    history,
    products: catalogue.map(toProductRef),
    suppliers,
    canApprove: activeClinic.role === "admin",
    today: todayISO(),
  };
}

/** Context for a brand-new order. */
export async function getNewOrderContext() {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const [catalogue, suppliers] = await Promise.all([products(supabase, activeClinic.id), supplierRefs(supabase, activeClinic.id)]);
  return {
    products: catalogue.map(toProductRef),
    suppliers,
    canApprove: activeClinic.role === "admin",
    today: todayISO(),
  };
}

/* ---------- Catalogue ---------- */

export async function listProducts() {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const [rows, suppliers] = await Promise.all([products(supabase, activeClinic.id), supplierRefs(supabase, activeClinic.id)]);
  return { rows, suppliers, clinicName: activeClinic.name };
}

export async function listSuppliers() {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const rows = await fetchAll<SupplierRaw>(
    (from, to) => supabase.from("suppliers").select(SUPPLIER_COLUMNS).eq("clinic_id", activeClinic.id).order("name").order("id").range(from, to),
    "suppliers",
  );
  return { rows: rows.map(toSupplier), clinicName: activeClinic.name };
}
