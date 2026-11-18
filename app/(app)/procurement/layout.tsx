import { PageHeader } from "@/components/shell/page-header";
import { ProcurementTabs } from "@/components/procurement/shared";

/** Static shell shared by every Procurement page; each page streams its own clinic data. */
export default function ProcurementLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-7xl flex-col">
      <PageHeader title="Procurement" description="Stock, suppliers and purchase orders for the active clinic." />
      <ProcurementTabs />
      {children}
    </div>
  );
}
