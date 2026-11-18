import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Billing" };

export default function Page() {
  return <ComingSoon title="Billing" description="Invoices, claims and payments." />;
}
