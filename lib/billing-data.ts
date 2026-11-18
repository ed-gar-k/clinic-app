// Billing reads from Supabase, always scoped to the signed-in user's active clinic.
// Server-only (uses the cookie-bound Supabase client). RLS enforces the same scoping in the
// database, so the clinic filter here is for correctness, not security.

import { createClient } from "@/lib/supabase/server";
import { requireClinic } from "@/lib/session";
import { roleLabel, type StaffRole } from "@/lib/session-types";
import {
  invoiceStatus,
  invoiceTotals,
  todayISO,
  type Invoice,
  type InvoiceRow,
  type InvoiceState,
  type PatientRef,
  type PaymentMethod,
  type Provider,
} from "@/lib/billing";

type PatientRaw = { id: string; first_name: string; last_name: string; mrn: string; insurance: string | null; primary_provider_id: string | null };

export const PATIENT_COLUMNS = "id, first_name, last_name, mrn, insurance, primary_provider_id";
type LineRaw = { position: number; code: string; description: string; quantity: number; unit_cents: number; taxable: boolean };
type PaymentRaw = { id: string; paid_on: string; amount_cents: number; method: PaymentMethod; reference: string; created_at: string };
type InvoiceRaw = {
  id: string;
  number: string;
  patient_id: string;
  provider_id: string | null;
  issue_date: string;
  due_date: string;
  state: InvoiceState;
  tax_rate: number | string;
  notes: string;
  patients: PatientRaw | null;
  invoice_line_items: LineRaw[];
  invoice_payments: PaymentRaw[];
};

const PAGE = 1000; // PostgREST's default max rows per request.

export const toPatientRef = (p: PatientRaw): PatientRef => ({
  id: p.id,
  name: `${p.first_name} ${p.last_name}`,
  mrn: p.mrn,
  insurance: p.insurance,
  primaryProviderId: p.primary_provider_id,
});

/** Every invoice in the active clinic, newest first, with totals and status worked out. */
export async function listInvoices(): Promise<{ rows: InvoiceRow[]; providers: Provider[]; today: string; clinicName: string }> {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const raw: InvoiceRaw[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("invoices")
      .select(
        "id, number, patient_id, provider_id, issue_date, due_date, state, tax_rate, notes," +
          " patients (" + PATIENT_COLUMNS + ")," +
          " invoice_line_items (position, code, description, quantity, unit_cents, taxable)," +
          " invoice_payments (id, paid_on, amount_cents, method, reference, created_at)",
      )
      .eq("clinic_id", activeClinic.id)
      .order("issue_date", { ascending: false })
      .order("number", { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Couldn't load invoices: ${error.message}`);
    raw.push(...(data as unknown as InvoiceRaw[]));
    if (!data || data.length < PAGE) break;
  }

  const today = todayISO();
  const rows = raw.map((r): InvoiceRow => {
    const inv = toInvoice(r);
    const totals = invoiceTotals(inv);
    return {
      id: r.id,
      number: r.number,
      patient: r.patients ? toPatientRef(r.patients) : null,
      providerId: r.provider_id,
      issueDate: r.issue_date,
      dueDate: r.due_date,
      state: r.state,
      totals,
      status: invoiceStatus(inv, totals, today),
      payments: inv.payments.map((p) => ({ date: p.date, amountCents: p.amountCents })),
    };
  });
  return { rows, providers: await listProviders(activeClinic.id), today, clinicName: activeClinic.name };
}

/** One invoice with its lines, payments and patient, or null if it isn't in the active clinic. */
export async function getInvoice(id: string) {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select(
      "id, number, patient_id, provider_id, issue_date, due_date, state, tax_rate, notes," +
        " patients (" + PATIENT_COLUMNS + ")," +
        " invoice_line_items (position, code, description, quantity, unit_cents, taxable)," +
        " invoice_payments (id, paid_on, amount_cents, method, reference, created_at)",
    )
    .eq("clinic_id", activeClinic.id)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the invoice: ${error.message}`);
  if (!data) return null;
  const r = data as unknown as InvoiceRaw;
  return {
    invoice: toInvoice(r),
    patient: r.patients ? toPatientRef(r.patients) : null,
    providers: await listProviders(activeClinic.id),
    today: todayISO(),
    clinic: activeClinic,
  };
}

/** Context for a brand-new invoice: clinic defaults, staff, and an optional prefilled patient. */
export async function getNewInvoiceContext(patientId?: string) {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const [{ data: clinic, error }, providers, patient] = await Promise.all([
    supabase.from("clinics").select("tax_rate").eq("id", activeClinic.id).single(),
    listProviders(activeClinic.id),
    patientId ? getPatientRef(patientId) : Promise.resolve(null),
  ]);
  if (error) throw new Error(`Couldn't load clinic settings: ${error.message}`);
  return { taxRate: Number(clinic.tax_rate), providers, patient, today: todayISO(), clinic: activeClinic };
}

/** A patient in the active clinic, or null. */
export async function getPatientRef(id: string): Promise<PatientRef | null> {
  const { activeClinic } = await requireClinic();
  const supabase = await createClient();
  const { data } = await supabase
    .from("patients")
    .select(PATIENT_COLUMNS)
    .eq("clinic_id", activeClinic.id)
    .eq("id", id)
    .maybeSingle();
  return data ? toPatientRef(data as PatientRaw) : null;
}

/** Staff at the clinic who can be put on an invoice, doctors first. */
async function listProviders(clinicId: string): Promise<Provider[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clinic_members")
    .select("user_id, role, profiles (full_name)")
    .eq("clinic_id", clinicId);
  if (error) throw new Error(`Couldn't load clinic staff: ${error.message}`);
  const rank = (r: StaffRole) => (r === "doctor" ? 0 : r === "nurse" ? 1 : 2);
  return (data as unknown as { user_id: string; role: StaffRole; profiles: { full_name: string } | null }[])
    .map((m) => ({ id: m.user_id, name: m.profiles?.full_name?.trim() || "Unnamed staff member", role: m.role }))
    .sort((a, b) => rank(a.role) - rank(b.role) || a.name.localeCompare(b.name))
    .map((m): Provider => ({ ...m, role: roleLabel[m.role] }));
}

function toInvoice(r: InvoiceRaw): Invoice {
  return {
    id: r.id,
    number: r.number,
    patientId: r.patient_id,
    providerId: r.provider_id,
    issueDate: r.issue_date,
    dueDate: r.due_date,
    state: r.state,
    taxRate: Number(r.tax_rate),
    notes: r.notes,
    lines: [...r.invoice_line_items]
      .sort((a, b) => a.position - b.position)
      .map((l, i) => ({ key: `${r.id}-${i}`, code: l.code, description: l.description, quantity: l.quantity, unitCents: l.unit_cents, taxable: l.taxable })),
    payments: [...r.invoice_payments]
      .sort((a, b) => a.paid_on.localeCompare(b.paid_on) || a.created_at.localeCompare(b.created_at))
      .map((p) => ({ id: p.id, date: p.paid_on, amountCents: p.amount_cents, method: p.method, reference: p.reference })),
  };
}
