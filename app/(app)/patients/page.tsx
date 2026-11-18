import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Patients" };

export default function Page() {
  return <ComingSoon title="Patients" description="Search and manage patient records." />;
}
