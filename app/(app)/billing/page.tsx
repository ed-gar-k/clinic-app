import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ConnectSupabaseNotice, NoClinicNotice } from "@/components/billing/billing-notices";
import { InvoicesTable } from "@/components/billing/invoices-table";
import { PageHeader } from "@/components/shell/page-header";
import { listInvoices } from "@/lib/billing-data";
import { getSession } from "@/lib/session";
import { supabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Billing" };

// Reads the session and per-clinic data, so it renders per request (loading.tsx streams first).
export const instant = false;

export default async function Page() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col">
      <PageHeader
        title="Billing"
        description="Invoices, payments and what's still owed."
        actions={
          <Link
            href="/billing/new"
            className="flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-sm font-semibold text-accent-ink hover:opacity-90"
          >
            <Plus className="size-4" aria-hidden="true" />
            New invoice
          </Link>
        }
      />
      <Invoices />
    </div>
  );
}

async function Invoices() {
  if (!supabaseConfigured) return <ConnectSupabaseNotice />;
  const { activeClinic } = await getSession();
  if (!activeClinic) return <NoClinicNotice />;
  const data = await listInvoices();
  // Keyed by clinic so filters and paging reset when you switch clinic.
  return <InvoicesTable key={activeClinic.id} {...data} />;
}
