import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Reports" };

export default function Page() {
  return <ComingSoon title="Reports" description="Clinical, operational and financial reports." />;
}
