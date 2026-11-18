import type { Metadata } from "next";
import { procurementGate } from "@/components/procurement/gate";
import { InventoryView } from "@/components/procurement/inventory-view";
import { getInventory } from "@/lib/procurement-data";

export const metadata: Metadata = { title: "Inventory" };

// Reads the session and per-clinic data, so it renders per request (loading.tsx streams first).
export const instant = false;

export default async function Page() {
  const gate = await procurementGate();
  if ("notice" in gate) return gate.notice;
  const data = await getInventory();
  // Keyed by clinic so filters and open rows reset when you switch clinic.
  return <InventoryView key={gate.clinicId} {...data} />;
}
