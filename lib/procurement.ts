// Procurement model shared by the server (lib/procurement-data.ts, lib/actions/procurement.ts)
// and the Procurement screens. No server imports here. Money is integer cents, quantities
// are whole units of the product's dispensing unit.

import { addDays, formatDate } from "@/lib/billing";

export { addDays, formatCents, formatDate, isUuid, newKey, parseCents, todayISO } from "@/lib/billing";

/* ---------- Catalogue ---------- */

export type Supplier = {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  leadTimeDays: number;
  notes: string;
  active: boolean;
};

export type Product = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  category: string;
  defaultSupplierId: string | null;
  unitCostCents: number;
  reorderPoint: number;
  reorderQuantity: number;
  tracksExpiry: boolean;
  active: boolean;
};

export type SupplierRef = { id: string; name: string; active: boolean; leadTimeDays: number };
export type ProductRef = Pick<Product, "id" | "sku" | "name" | "unit" | "unitCostCents" | "defaultSupplierId" | "tracksExpiry" | "active">;

/* ---------- Stock ---------- */

export type Batch = {
  id: string;
  productId: string;
  batchNo: string;
  expiryDate: string | null;
  quantity: number;
  receivedOn: string;
};

export type StockLevel = {
  product: Product;
  onHand: number;
  expiredQuantity: number;
  nextExpiry: string | null;
  stockValueCents: number;
  dispensed30d: number;
  onOrder: number;
  inDraft: number;
  batches: Batch[];
};

/** How close a batch is to expiry. "soon" is within EXPIRY_WARNING_DAYS. */
export type ExpiryStatus = "expired" | "soon" | "ok" | "none";
export const EXPIRY_WARNING_DAYS = 90;

export function expiryStatus(expiry: string | null, today: string): ExpiryStatus {
  if (!expiry) return "none";
  if (expiry < today) return "expired";
  if (expiry <= addDays(today, EXPIRY_WARNING_DAYS)) return "soon";
  return "ok";
}

/** Overall state of a product's stock, worst first. */
export type StockStatus = "out" | "reorder" | "expired" | "expiring" | "ok";

export function stockStatus(s: StockLevel, today: string): StockStatus {
  if (s.onHand <= 0) return "out";
  if (s.product.reorderPoint > 0 && s.onHand + s.onOrder <= s.product.reorderPoint) return "reorder";
  if (s.expiredQuantity > 0) return "expired";
  if (expiryStatus(s.nextExpiry, today) === "soon") return "expiring";
  return "ok";
}

export const stockStatusLabel: Record<StockStatus, string> = {
  out: "Out of stock",
  reorder: "Reorder",
  expired: "Expired stock",
  expiring: "Expiring soon",
  ok: "In stock",
};

/* ---------- Reorder suggestions ---------- */

export type ReorderSuggestion = {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  defaultSupplierId: string | null;
  unitCostCents: number;
  onHand: number;
  onOrder: number;
  inDraft: number;
  reorderPoint: number;
  reorderQuantity: number;
  dispensed30d: number;
  dailyUse: number;
  leadDays: number;
  /** null when nothing was dispensed in the last 30 days. */
  daysOfCover: number | null;
  belowReorderPoint: boolean;
  runsOutBeforeDelivery: boolean;
  suggestedQuantity: number;
};

/* ---------- Purchase orders ---------- */

export type PoState = "draft" | "approved" | "sent" | "received" | "cancelled";

export const poStateLabel: Record<PoState, string> = {
  draft: "Draft",
  approved: "Approved",
  sent: "Sent",
  received: "Received",
  cancelled: "Cancelled",
};

export type PoLine = {
  /** Client-side key only; lines are replaced wholesale on save. */
  key: string;
  /** Database id, used when receiving. null for lines not saved yet. */
  id: string | null;
  productId: string;
  quantity: number;
  unitCostCents: number;
  /** Set when the order is received. */
  receivedQuantity: number | null;
};

export type PurchaseOrder = {
  /** null until the draft is first saved. */
  id: string | null;
  number: string | null;
  supplierId: string;
  state: PoState;
  orderDate: string;
  expectedDate: string | null;
  notes: string;
  lines: PoLine[];
};

/** Who did what, and when. Read-only, from the database's audit stamps. */
export type PoHistory = {
  createdBy: string | null;
  createdAt: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  sentAt: string | null;
  receivedBy: string | null;
  receivedAt: string | null;
  cancelledAt: string | null;
};

export type PoRow = {
  id: string;
  number: string;
  supplierId: string;
  supplierName: string;
  state: PoState;
  orderDate: string;
  expectedDate: string | null;
  lineCount: number;
  units: number;
  totalCents: number;
};

/** One line received at the door. */
export type ReceivedLine = { lineId: string; quantity: number; batchNo: string; expiryDate: string | null };

export const poTotal = (lines: Pick<PoLine, "quantity" | "unitCostCents">[]) =>
  lines.reduce((s, l) => s + l.quantity * l.unitCostCents, 0);

/** Whole-number quantity from user input, or null. */
export function parseQuantity(input: string): number | null {
  const clean = input.replace(/[,\s]/g, "");
  if (!/^\d+$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isSafeInteger(n) ? n : null;
}

export const shortDate = (d: string) => formatDate(d, { day: "numeric", month: "short", year: "numeric" });
export const formatQty = (n: number) => new Intl.NumberFormat("en-US").format(n);
