import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "EMR" };

export default function Page() {
  return <ComingSoon title="EMR" description="Visit notes, problem lists, medications and allergies." />;
}
