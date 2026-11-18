import type { Metadata } from "next";
import { ConnectSupabaseNotice, NoClinicNotice } from "@/components/billing/billing-notices";
import { InvoiceEditor } from "@/components/billing/invoice-editor";
import { blankInvoice, isUuid } from "@/lib/billing";
import { getNewInvoiceContext } from "@/lib/billing-data";
import { getSession } from "@/lib/session";
import { supabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "New invoice" };

// Invoice pages read the URL and per-clinic data, so they render per request.
export const instant = false;

/** `/billing/new?patient=<uuid>` opens the builder with that patient filled in (if they're in the active clinic). */
export default async function Page({ searchParams }: PageProps<"/billing/new">) {
  const { patient } = await searchParams;
  if (!supabaseConfigured) return <ConnectSupabaseNotice />;
  const { activeClinic } = await getSession();
  if (!activeClinic) return <NoClinicNotice />;
  const ctx = await getNewInvoiceContext(isUuid(patient) ? patient : undefined);
  return (
    <InvoiceEditor
      key={activeClinic.id}
      initial={blankInvoice(ctx.today, ctx.taxRate, ctx.patient)}
      patient={ctx.patient}
      providers={ctx.providers}
      today={ctx.today}
    />
  );
}
