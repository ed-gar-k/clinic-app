"use client";

import { useEffect, useRef } from "react";
import { Menu, Search } from "lucide-react";

type TopbarProps = { onOpenMenu: () => void; menuOpen: boolean; account: React.ReactNode };

export function Topbar({ onOpenMenu, menuOpen, account }: TopbarProps) {
  return (
    // Only the search box flexes; everything else keeps its size, so the bar can't grow
    // wider than a phone screen however long the clinic or user name is.
    <header className="sticky top-0 z-30 flex h-16 min-w-0 items-center gap-2 border-b border-line bg-surface/90 px-4 backdrop-blur sm:gap-3 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onOpenMenu}
        className="-ml-1 shrink-0 rounded-md p-2 text-muted hover:bg-sunk hover:text-ink lg:hidden"
        aria-label="Open menu"
        aria-expanded={menuOpen}
        aria-controls="mobile-sidebar"
      >
        <Menu className="size-5" />
      </button>

      <GlobalSearch />

      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">{account}</div>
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
        className="h-10 w-full min-w-0 rounded-md border border-line bg-bg pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:pr-9"
      />
      <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-surface px-1.5 font-mono text-[11px] text-muted sm:block">
        /
      </kbd>
    </form>
  );
}
