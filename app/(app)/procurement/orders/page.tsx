import type { Metadata } from "next";
import { procurementGate } from "@/components/procurement/gate";
import { OrdersTable } from "@/components/procurement/orders-table";
import { listOrders } from "@/lib/procurement-data";

export const metadata: Metadata = { title: "Purchase orders" };

export const instant = false;

export default async function Page() {
  const gate = await procurementGate();
  if ("notice" in gate) return gate.notice;
  const data = await listOrders();
  return <OrdersTable key={gate.clinicId} {...data} />;
}
