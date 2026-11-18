import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Lab" };

export default function Page() {
  return <ComingSoon title="Lab" description="Lab orders and results." />;
}
