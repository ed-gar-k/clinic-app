import { AppShell } from "@/components/shell/app-shell";
import { TopbarAccount } from "@/components/shell/topbar-account";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell account={<TopbarAccount />}>{children}</AppShell>;
}
