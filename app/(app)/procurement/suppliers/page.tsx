import type { Metadata } from "next";
import { procurementGate } from "@/components/procurement/gate";
import { SuppliersView } from "@/components/procurement/suppliers-view";
import { listSuppliers } from "@/lib/procurement-data";

export const metadata: Metadata = { title: "Suppliers" };

export const instant = false;

export default async function Page() {
  const gate = await procurementGate();
  if ("notice" in gate) return gate.notice;
  const data = await listSuppliers();
  return <SuppliersView key={gate.clinicId} {...data} />;
}
