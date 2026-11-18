import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Pharmacy" };

export default function Page() {
  return <ComingSoon title="Pharmacy" description="Dispensing, stock levels and prescriptions." />;
}
