"use client";

import { useEffect, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Building2,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  LogOut,
  Menu,
  Search,
  Settings,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { clinics, currentUser } from "./nav";
import { cn } from "@/lib/utils";

type TopbarProps = { onOpenMenu: () => void; menuOpen: boolean };

export function Topbar({ onOpenMenu, menuOpen }: TopbarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onOpenMenu}
        className="-ml-1 rounded-md p-2 text-muted hover:bg-sunk hover:text-ink lg:hidden"
        aria-label="Open menu"
        aria-expanded={menuOpen}
        aria-controls="mobile-sidebar"
      >
        <Menu className="size-5" />
      </button>

      <GlobalSearch />

      <div className="ml-auto flex items-center gap-2">
        <ClinicSwitcher />
        <UserMenu />
      </div>
    </header>
  );
}

function GlobalSearch() {
  const inputRef = useRef<HTMLInputElement>(null);

  // "/" focuses search from anywhere, unless the user is already typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <form
      role="search"
      onSubmit={(e) => e.preventDefault()}
      className="relative min-w-0 max-w-md flex-1"
    >
      <label htmlFor="global-search" className="sr-only">
        Search patients, appointments and invoices
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input
        ref={inputRef}
        id="global-search"
        type="search"
        placeholder="Search patients, MRN, invoices…"
        className="h-10 w-full rounded-md border border-line bg-bg pl-9 pr-9 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
      />
      <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-surface px-1.5 font-mono text-[11px] text-muted sm:block">
        /
      </kbd>
    </form>
  );
}

const menuContent =
  "z-50 min-w-60 rounded-lg border border-line bg-surface p-1.5 text-sm text-ink shadow-lg shadow-black/10";
const menuItem =
  "flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 outline-none data-[highlighted]:bg-sunk";

function ClinicSwitcher() {
  const [clinicId, setClinicId] = useState(clinics[0].id);
  const clinic = clinics.find((c) => c.id === clinicId) ?? clinics[0];

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="flex h-10 items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-sm hover:bg-sunk data-[state=open]:bg-sunk"
        aria-label={`Current clinic: ${clinic.name}. Switch clinic`}
      >
        <span className="grid size-6 place-items-center rounded bg-accent-soft text-accent">
          <Building2 className="size-3.5" />
        </span>
        <span className="hidden max-w-44 truncate font-medium md:block">{clinic.name}</span>
        <ChevronsUpDown className="size-4 text-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className={menuContent}>
          <DropdownMenu.Label className="px-2.5 pb-1 pt-1.5 font-mono text-[11px] uppercase tracking-wider text-muted">
            Switch clinic
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={clinicId} onValueChange={setClinicId}>
            {clinics.map((c) => (
              <DropdownMenu.RadioItem key={c.id} value={c.id} className={menuItem}>
                <span className="grid size-7 shrink-0 place-items-center rounded bg-sunk text-muted">
                  <Building2 className="size-4" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{c.name}</span>
                  <span className="text-xs text-muted">{c.location}</span>
                </span>
                <DropdownMenu.ItemIndicator className="ml-auto text-accent">
                  <Check className="size-4" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function UserMenu() {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="flex h-10 items-center gap-2 rounded-md pl-1 pr-2 hover:bg-sunk data-[state=open]:bg-sunk"
        aria-label={`Account menu for ${currentUser.name}`}
      >
        <span className="grid size-8 place-items-center rounded-full bg-accent font-display text-xs font-bold text-accent-ink">
          {currentUser.initials}
        </span>
        <span className="hidden flex-col items-start leading-tight xl:flex">
          <span className="text-sm font-medium">{currentUser.name}</span>
          <span className="text-xs text-muted">{currentUser.role}</span>
        </span>
        <ChevronDown className="hidden size-4 text-muted sm:block" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className={menuContent}>
          <div className="px-2.5 py-2">
            <p className="font-medium">{currentUser.name}</p>
            <p className="truncate text-xs text-muted">{currentUser.email}</p>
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
          <DropdownMenu.Item className={cn(menuItem, "text-critical")}>
            <LogOut className="size-4" /> Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
