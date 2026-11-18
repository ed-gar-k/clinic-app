import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PatientsTable } from "@/components/patients/patients-table";
import { PageHeader } from "@/components/shell/page-header";
import { getPatientRows } from "@/lib/patient-record";

export const metadata: Metadata = { title: "Patients" };

export default function Page() {
  const rows = getPatientRows();
  return (
    <div className="mx-auto flex max-w-7xl flex-col">
      <PageHeader
        title="Patients"
        description="Search records, check balances and open a patient's chart."
        actions={
          <Link
            href="/appointments"
            className="flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-sm font-semibold text-accent-ink hover:opacity-90"
          >
            <Plus className="size-4" aria-hidden="true" />
            New appointment
          </Link>
        }
      />
      <PatientsTable rows={rows} />
    </div>
  );
}
