"use server";

// Billing writes. Each action re-reads the session and active clinic itself, validates its
// input, and lets the database (RLS + triggers + save_invoice_draft) have the final say.

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireClinic } from "@/lib/session";
import { PATIENT_COLUMNS, toPatientRef } from "@/lib/billing-data";
import { isUuid, paymentMethodLabel, type Invoice, type PatientRef, type PaymentMethod } from "@/lib/billing";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Saves a draft (creating it if `invoice.id` is null). With `issue`, validates and issues it in the same transaction. */
export async function saveInvoice(invoice: Invoice, issue: boolean): Promise<Result<{ id: string; number: string }>> {
  const { activeClinic } = await requireClinic();

  if (!isUuid(invoice.patientId)) return fail("Choose a patient.");
  if (invoice.id !== null && !isUuid(invoice.id)) return fail("That invoice doesn't exist.");
  if (invoice.providerId !== null && !isUuid(invoice.providerId)) return fail("Choose a valid doctor.");
  if (!ISO_DATE.test(invoice.issueDate) || !ISO_DATE.test(invoice.dueDate)) return fail("Enter valid dates.");
  if (invoice.dueDate < invoice.issueDate) return fail("The due date can't be before the issue date.");
  if (!(invoice.taxRate >= 0 && invoice.taxRate <= 30)) return fail("Tax rate must be between 0% and 30%.");
  if (invoice.notes.length > 2000) return fail("Notes are limited to 2,000 characters.");
  const lines = invoice.lines.filter((l) => l.description.trim() || l.unitCents);
  for (const l of lines) {
    if (!l.description.trim()) return fail("Every line needs a description.");
    if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 10_000) return fail("Quantities must be whole numbers of 1 or more.");
    if (!Number.isInteger(l.unitCents) || l.unitCents < 0 || l.unitCents > 100_000_000) return fail("Enter a valid unit price.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("save_invoice_draft", {
      payload: {
        id: invoice.id,
        clinic_id: activeClinic.id,
        patient_id: invoice.patientId,
        provider_id: invoice.providerId,
        issue_date: invoice.issueDate,
        due_date: invoice.dueDate,
        tax_rate: invoice.taxRate,
        notes: invoice.notes.trim(),
        issue,
        lines: lines.map((l) => ({
          code: l.code.trim(),
          description: l.description.trim(),
          quantity: l.quantity,
          unit_cents: l.unitCents,
          taxable: l.taxable,
        })),
      },
    })
    .single<{ invoice_id: string; invoice_number: string }>();
  if (error) return fail(dbMessage(error, "Couldn't save the invoice."));

  refresh();
  return { ok: true, id: data.invoice_id, number: data.invoice_number };
}

/** Records a payment on an issued invoice. The database refuses anything over the balance. */
export async function recordPayment(
  invoiceId: string,
  p: { amountCents: number; method: PaymentMethod; date: string; reference: string },
): Promise<Result> {
  const { activeClinic } = await requireClinic();
  if (!isUuid(invoiceId)) return fail("That invoice doesn't exist.");
  if (!Number.isInteger(p.amountCents) || p.amountCents <= 0) return fail("Enter an amount more than zero.");
  if (!(p.method in paymentMethodLabel)) return fail("Choose a payment method.");
  if (!ISO_DATE.test(p.date)) return fail("Enter a valid date.");

  const supabase = await createClient();
  const { error } = await supabase.from("invoice_payments").insert({
    clinic_id: activeClinic.id,
    invoice_id: invoiceId,
    amount_cents: p.amountCents,
    method: p.method,
    paid_on: p.date,
    reference: p.reference.trim().slice(0, 200),
  });
  if (error) return fail(dbMessage(error, "Couldn't record the payment."));
  refresh();
  return { ok: true };
}

/** Voids an issued invoice. The database refuses if any payment has been recorded. */
export async function voidInvoice(invoiceId: string): Promise<Result> {
  const { activeClinic } = await requireClinic();
  if (!isUuid(invoiceId)) return fail("That invoice doesn't exist.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .update({ state: "void" })
    .eq("id", invoiceId)
    .eq("clinic_id", activeClinic.id)
    .eq("state", "issued")
    .select("id");
  if (error) return fail(dbMessage(error, "Couldn't void the invoice."));
  if (!data?.length) return fail("Only issued invoices can be voided.");
  refresh();
  return { ok: true };
}

/** Active patients in the active clinic matching every word of `query` (name or MRN). */
export async function searchPatients(query: string): Promise<PatientRef[]> {
  const { activeClinic } = await requireClinic();
  // Keep only characters that can't break PostgREST's filter syntax or act as wildcards.
  const words = query
    .replace(/[^\p{L}\p{N}' -]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
  const supabase = await createClient();
  let q = supabase
    .from("patients")
    .select(PATIENT_COLUMNS)
    .eq("clinic_id", activeClinic.id)
    .eq("status", "active");
  for (const w of words) q = q.or(`first_name.ilike.%${w}%,last_name.ilike.%${w}%,mrn.ilike.%${w}%`);
  const { data, error } = await q.order("last_name").order("first_name").limit(8);
  if (error) throw new Error(`Couldn't search patients: ${error.message}`);
  return (data ?? []).map(toPatientRef);
}

/* ---------- helpers ---------- */

function fail(error: string) {
  return { ok: false as const, error };
}

/** Our own `raise exception` messages are written for staff; anything else gets a generic line. */
function dbMessage(e: { code?: string; message: string }, fallback: string) {
  if (e.code === "P0001" || e.code === "P0002") return e.message;
  if (e.code === "42501") return "You don't have permission to do that at this clinic.";
  console.error(fallback, e);
  return fallback;
}
