import Link from "next/link";
import { Building2, DatabaseZap, FileText } from "lucide-react";

const wrap = "mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border border-dashed border-line bg-surface px-6 py-16 text-center";

/** Billing and Procurement read and write real records, so they have no mock fallback. */
export function ConnectSupabaseNotice({ feature = "Billing", stores = "invoices and payments" }: { feature?: string; stores?: string }) {
  return (
    <div className={wrap}>
      <DatabaseZap className="size-10 text-muted/60" aria-hidden="true" />
      <h2 className="font-display text-lg font-bold">Connect Supabase to use {feature}</h2>
      <p className="text-sm text-muted">
        {feature} stores {stores} in your database. Copy <code className="font-mono text-xs">.env.example</code> to{" "}
        <code className="font-mono text-xs">.env.local</code>, add your project URL and publishable key, then restart the dev server.
      </p>
    </div>
  );
}

export function NoClinicNotice({ what = "Invoices" }: { what?: string }) {
  return (
    <div className={wrap}>
      <Building2 className="size-10 text-muted/60" aria-hidden="true" />
      <h2 className="font-display text-lg font-bold">You&apos;re not in a clinic yet</h2>
      <p className="text-sm text-muted">{what} belong to a clinic. Ask a clinic administrator to add you, then reload this page.</p>
    </div>
  );
}

export function InvoiceNotFound({ clinicName }: { clinicName?: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-20 text-center">
      <FileText className="size-10 text-muted/60" aria-hidden="true" />
      <h1 className="font-display text-xl font-bold">Invoice not found</h1>
      <p className="text-sm text-muted">
        {clinicName ? `There's no such invoice at ${clinicName}. If it belongs to another clinic, switch clinic from the top bar.` : "It may have been deleted, or the link is wrong."}
      </p>
      <Link
        href="/billing"
        className="inline-flex h-9 items-center justify-center rounded-md bg-accent px-3.5 text-sm font-semibold text-accent-ink hover:opacity-90"
      >
        Back to billing
      </Link>
    </div>
  );
}
