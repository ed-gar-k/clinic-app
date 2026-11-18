import type { Metadata } from "next";
import { ConnectSupabaseNotice, InvoiceNotFound, NoClinicNotice } from "@/components/billing/billing-notices";
import { InvoiceEditor } from "@/components/billing/invoice-editor";
import { isUuid } from "@/lib/billing";
import { getInvoice } from "@/lib/billing-data";
import { getSession } from "@/lib/session";
import { supabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Invoice" };

// Invoice pages read the URL and per-clinic data, so they render per request.
export const instant = false;

export default async function Page({ params }: PageProps<"/billing/[id]">) {
  const { id } = await params;
  if (!supabaseConfigured) return <ConnectSupabaseNotice />;
  const { activeClinic } = await getSession();
  if (!activeClinic) return <NoClinicNotice />;
  const data = isUuid(id) ? await getInvoice(id) : null;
  if (!data) return <InvoiceNotFound clinicName={activeClinic.name} />;
  return <InvoiceEditor initial={data.invoice} patient={data.patient} providers={data.providers} today={data.today} />;
}
