import { Suspense } from "react";
import { getSession, roleLabel } from "@/lib/session";
import { AccountMenusSkeleton, ClinicSwitcher, UserMenu } from "./account-menus";

/**
 * Clinic switcher and account menu, filled from the real session. Reading the session is a
 * request-time read, so it streams in behind Suspense and the rest of the shell stays static.
 */
export function TopbarAccount() {
  return (
    <Suspense fallback={<AccountMenusSkeleton />}>
      <AccountMenus />
    </Suspense>
  );
}

async function AccountMenus() {
  const { user, clinics, activeClinic, demo } = await getSession();
  return (
    <>
      <ClinicSwitcher clinics={clinics} activeId={activeClinic?.id ?? null} />
      <UserMenu user={user} role={activeClinic ? roleLabel[activeClinic.role] : null} demo={demo} />
    </>
  );
}
