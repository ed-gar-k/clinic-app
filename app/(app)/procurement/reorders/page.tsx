import type { Metadata } from "next";
import { procurementGate } from "@/components/procurement/gate";
import { ReordersView } from "@/components/procurement/reorders-view";
import { getReorderSuggestions } from "@/lib/procurement-data";

export const metadata: Metadata = { title: "Suggested reorders" };

export const instant = false;

export default async function Page() {
  const gate = await procurementGate();
  if ("notice" in gate) return gate.notice;
  const data = await getReorderSuggestions();
  return <ReordersView key={gate.clinicId} {...data} />;
}
