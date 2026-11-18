import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Appointments" };

export default function Page() {
  return <ComingSoon title="Appointments" description="Book, reschedule and check in patients." />;
}
