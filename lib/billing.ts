// Billing model shared by the server (lib/billing-data.ts, lib/actions/billing.ts) and the
// Billing screens. All money is integer cents so totals never drift. The same maths runs in
// the database (public.invoice_summaries), so the screen and the ledger always agree.

import { CURRENCY } from "@/lib/utils";

/* ---------- Types ---------- */

/** What staff did to the invoice. Payment status is derived, never stored. */
export type InvoiceState = "draft" | "issued" | "void";
export type InvoiceStatus = "draft" | "unpaid" | "partial" | "paid" | "overdue" | "void";
export type PaymentMethod = "insurance" | "card" | "cash" | "bank";

export type LineItem = {
  /** Client-side key only; line items are replaced wholesale on save. */
  key: string;
  code: string;
  description: string;
  quantity: number;
  unitCents: number;
  taxable: boolean;
};

export type Payment = {
  id: string;
  date: string;
  amountCents: number;
  method: PaymentMethod;
  reference: string;
};

export type Invoice = {
  /** null until the draft is first saved. */
  id: string | null;
  /** Assigned by the database when the draft is first saved. */
  number: string | null;
  patientId: string;
  providerId: string | null;
  issueDate: string;
  dueDate: string;
  state: InvoiceState;
  /** Percent, e.g. 8.25. Applied to taxable lines only. */
  taxRate: number;
  lines: LineItem[];
  payments: Payment[];
  notes: string;
};

export type PatientRef = { id: string; name: string; mrn: string; insurance: string | null; primaryProviderId: string | null };
export type Provider = { id: string; name: string; role: string };

/** One row of the invoice list, with totals already worked out. */
export type InvoiceRow = {
  id: string;
  number: string;
  patient: PatientRef | null;
  providerId: string | null;
  issueDate: string;
  dueDate: string;
  state: InvoiceState;
  totals: Totals;
  status: InvoiceStatus;
  payments: { date: string; amountCents: number }[];
};

/* ---------- Settings ---------- */

export const PAYMENT_TERMS_DAYS = 30;

export const paymentMethodLabel: Record<PaymentMethod, string> = {
  insurance: "Insurance",
  card: "Card",
  cash: "Cash",
  bank: "Bank transfer",
};

export const statusLabel: Record<InvoiceStatus, string> = {
  draft: "Draft",
  unpaid: "Unpaid",
  partial: "Partly paid",
  paid: "Paid",
  overdue: "Overdue",
  void: "Void",
};

/* ---------- Fee catalogue ---------- */

export type CatalogItem = { code: string; description: string; unitCents: number; taxable: boolean; group: "Visits" | "Services" | "Supplies" };

export const catalog: CatalogItem[] = [
  { code: "VIS-CON", description: "Consultation visit", unitCents: 12000, taxable: false, group: "Visits" },
  { code: "VIS-FUP", description: "Follow-up visit", unitCents: 8500, taxable: false, group: "Visits" },
  { code: "VIS-PRC", description: "Procedure visit", unitCents: 24000, taxable: false, group: "Visits" },
  { code: "VIS-VAC", description: "Vaccination visit", unitCents: 6000, taxable: false, group: "Visits" },
  { code: "VIS-LAB", description: "Lab review visit", unitCents: 7000, taxable: false, group: "Visits" },
  { code: "VIS-WCC", description: "Well check visit", unitCents: 14000, taxable: false, group: "Visits" },
  { code: "VIS-PRN", description: "Prenatal visit", unitCents: 15000, taxable: false, group: "Visits" },
  { code: "SVC-DRAW", description: "Lab draw", unitCents: 4500, taxable: false, group: "Services" },
  { code: "SVC-ECG", description: "Electrocardiogram (ECG)", unitCents: 6500, taxable: false, group: "Services" },
  { code: "SVC-SPIR", description: "Spirometry", unitCents: 5500, taxable: false, group: "Services" },
  { code: "SVC-INJ", description: "Injection administration", unitCents: 2500, taxable: false, group: "Services" },
  { code: "SVC-WND", description: "Wound dressing", unitCents: 4000, taxable: false, group: "Services" },
  { code: "SUP-BAND", description: "Elastic bandage", unitCents: 1200, taxable: true, group: "Supplies" },
  { code: "SUP-BRACE", description: "Wrist brace", unitCents: 3800, taxable: true, group: "Supplies" },
  { code: "SUP-SPACER", description: "Inhaler spacer", unitCents: 2400, taxable: true, group: "Supplies" },
  { code: "SUP-NEB", description: "Nebulizer kit", unitCents: 3200, taxable: true, group: "Supplies" },
  { code: "SUP-STRIP", description: "Glucose test strips (50)", unitCents: 2800, taxable: true, group: "Supplies" },
];

/* ---------- Math ---------- */

export type Totals = {
  subtotal: number;
  taxable: number;
  tax: number;
  total: number;
  paid: number;
  balance: number;
};

/** Half-typed inputs (empty quantity, blank tax rate) count as zero rather than NaN. */
const num = (n: number) => (Number.isFinite(n) ? n : 0);

export const lineTotal = (l: Pick<LineItem, "quantity" | "unitCents">) => Math.round(num(l.quantity) * num(l.unitCents));

export function invoiceTotals(inv: {
  lines: Pick<LineItem, "quantity" | "unitCents" | "taxable">[];
  payments: Pick<Payment, "amountCents">[];
  taxRate: number;
}): Totals {
  const subtotal = inv.lines.reduce((s, l) => s + lineTotal(l), 0);
  const taxable = inv.lines.reduce((s, l) => s + (l.taxable ? lineTotal(l) : 0), 0);
  // Matches round() in public.invoice_summaries (half away from zero; amounts are never negative).
  const tax = Math.round((taxable * num(inv.taxRate)) / 100);
  const total = subtotal + tax;
  const paid = inv.payments.reduce((s, p) => s + p.amountCents, 0);
  return { subtotal, taxable, tax, total, paid, balance: total - paid };
}

/** Payment status shown on badges. Overdue once the due date has passed with money still owed. */
export function invoiceStatus(inv: Pick<Invoice, "state" | "dueDate">, totals: Totals, today: string): InvoiceStatus {
  if (inv.state === "void") return "void";
  if (inv.state === "draft") return "draft";
  if (totals.balance <= 0) return "paid";
  if (inv.dueDate < today) return "overdue";
  return totals.paid > 0 ? "partial" : "unpaid";
}

/** Formats cents with two decimals, e.g. $1,234.50. */
export function formatCents(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: CURRENCY }).format(cents / 100);
}

/** Parses "12.5", "$1,200" etc. into cents, or null if it isn't a non-negative amount. */
export function parseCents(input: string): number | null {
  const clean = input.replace(/[^0-9.]/g, "");
  if (!clean || !/^\d*\.?\d*$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

export const newKey = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

/* ---------- New invoice ---------- */

/** A blank draft for /billing/new, using the clinic's tax rate and an optional prefilled patient. */
export function blankInvoice(today: string, taxRate: number, patient: PatientRef | null): Invoice {
  return {
    id: null,
    number: null,
    patientId: patient?.id ?? "",
    providerId: patient?.primaryProviderId ?? null,
    issueDate: today,
    dueDate: addDays(today, PAYMENT_TERMS_DAYS),
    state: "draft",
    taxRate,
    lines: [],
    payments: [],
    notes: "",
  };
}

/* ---------- Dates (ISO "YYYY-MM-DD", UTC to match the database's current_date) ---------- */

export const todayISO = () => new Date().toISOString().slice(0, 10);

export function addDays(d: string, n: number) {
  const [y, m, day] = d.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day + n));
  return dt.toISOString().slice(0, 10);
}

export function formatDate(d: string, opts: Intl.DateTimeFormatOptions) {
  const [y, m, day] = d.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts }).format(new Date(Date.UTC(y, m - 1, day)));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === "string" && UUID.test(s);
