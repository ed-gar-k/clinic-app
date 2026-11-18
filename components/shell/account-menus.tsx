"use client";

import { useOptimistic, useTransition } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Building2, Check, ChevronDown, ChevronsUpDown, CircleHelp, LoaderCircle, LogOut, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { switchClinic } from "@/lib/actions/clinic";
import { createClient } from "@/lib/supabase/client";
import { roleLabel, type ClinicMembership, type ShellUser } from "@/lib/session-types";
import { cn } from "@/lib/utils";

// Never wider than the screen minus a gutter, so long names and emails truncate instead
// of pushing the menu off a phone screen.
const menuContent =
  "z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-line bg-surface p-1.5 text-sm text-ink shadow-lg shadow-black/10";
const menuItem =
  "flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 outline-none data-[highlighted]:bg-sunk data-[disabled]:cursor-default data-[disabled]:opacity-60";
const menuLabel = "px-2.5 pb-1 pt-1.5 font-mono text-[11px] uppercase tracking-wider text-muted";

export function ClinicSwitcher({ clinics, activeId }: { clinics: ClinicMembership[]; activeId: string | null }) {
  const [pending, startTransition] = useTransition();
  const [shownId, setShownId] = useOptimistic(activeId);
  const clinic = clinics.find((c) => c.id === shownId) ?? null;

  const choose = (id: string) => {
    if (id === shownId) return;
    const name = clinics.find((c) => c.id === id)?.name;
    startTransition(async () => {
      setShownId(id);
      const res = await switchClinic(id);
      if (res.ok) toast.success(`Switched to ${name}`);
      else toast.error(res.error);
    });
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="flex h-10 min-w-0 items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-sm hover:bg-sunk data-[state=open]:bg-sunk"
        aria-label={clinic ? `Current clinic: ${clinic.name}. Switch clinic` : "No clinic selected"}
        aria-busy={pending || undefined}
      >
        <span className="grid size-6 shrink-0 place-items-center rounded bg-accent-soft text-accent">
          {pending ? <LoaderCircle className="size-3.5 animate-spin" /> : <Building2 className="size-3.5" />}
        </span>
        <span className="hidden min-w-0 max-w-44 truncate font-medium md:block">{clinic?.name ?? "No clinic"}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={12} className={menuContent}>
          <DropdownMenu.Label className={menuLabel}>{clinics.length > 1 ? "Switch clinic" : "Your clinic"}</DropdownMenu.Label>
          {clinics.length === 0 ? (
            <p className="px-2.5 pb-2 pt-1 text-sm text-muted">
              You aren&apos;t a member of any clinic yet. Ask a clinic administrator to add you.
            </p>
          ) : (
            <DropdownMenu.RadioGroup value={shownId ?? ""} onValueChange={choose}>
              {clinics.map((c) => (
                <DropdownMenu.RadioItem key={c.id} value={c.id} className={menuItem} disabled={pending}>
                  <span className="grid size-7 shrink-0 place-items-center rounded bg-sunk text-muted">
                    <Building2 className="size-4" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium" title={c.name}>{c.name}</span>
                    <span className="truncate text-xs text-muted">
                      {[c.location, roleLabel[c.role]].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <DropdownMenu.ItemIndicator className="ml-auto shrink-0 text-accent">
                    <Check className="size-4" />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function UserMenu({ user, role, demo }: { user: ShellUser; role: string | null; demo: boolean }) {
  const router = useRouter();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="flex h-10 min-w-0 shrink-0 items-center gap-2 rounded-md pl-1 pr-1 hover:bg-sunk data-[state=open]:bg-sunk sm:pr-2"
        aria-label={`Account menu for ${user.name}`}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-display text-xs font-bold text-accent-ink">
          {user.initials}
        </span>
        <span className="hidden min-w-0 max-w-40 flex-col items-start leading-tight xl:flex">
          <span className="max-w-full truncate text-sm font-medium">{user.name}</span>
          {role && <span className="text-xs text-muted">{role}</span>}
        </span>
        <ChevronDown className="hidden size-4 shrink-0 text-muted sm:block" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={12} className={menuContent}>
          <div className="min-w-0 px-2.5 py-2">
            <p className="truncate font-medium" title={user.name}>{user.name}</p>
            <p className="truncate text-xs text-muted" title={user.email}>{user.email}</p>
            {role && <p className="mt-0.5 text-xs text-muted">{role}{demo && " · demo data"}</p>}
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item className={menuItem} asChild>
            <Link href="/settings">
              <UserRound className="size-4 text-muted" /> My profile
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItem} asChild>
            <Link href="/settings">
              <Settings className="size-4 text-muted" /> Settings
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItem}>
            <CircleHelp className="size-4 text-muted" /> Help and support
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item
            className={cn(menuItem, "text-critical")}
            disabled={demo}
            onSelect={async () => {
              await createClient().auth.signOut();
              router.replace("/login");
              router.refresh();
            }}
          >
            <LogOut className="size-4" /> Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Same footprint as the real controls, so nothing shifts when they stream in. */
export function AccountMenusSkeleton() {
  return (
    <div className="flex items-center gap-2" aria-hidden="true">
      <div className="h-10 w-[70px] animate-pulse rounded-md border border-line bg-sunk md:w-56" />
      <div className="size-8 animate-pulse rounded-full bg-sunk" />
    </div>
  );
}
