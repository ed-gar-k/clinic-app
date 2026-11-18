import type { Metadata } from "next";
import { procurementGate } from "@/components/procurement/gate";
import { ProductsView } from "@/components/procurement/products-view";
import { listProducts } from "@/lib/procurement-data";

export const metadata: Metadata = { title: "Products" };

export const instant = false;

export default async function Page() {
  const gate = await procurementGate();
  if ("notice" in gate) return gate.notice;
  const data = await listProducts();
  return <ProductsView key={gate.clinicId} {...data} />;
}
