"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { primaryNav, secondaryNav, type NavItem } from "./nav";
import { cn } from "@/lib/utils";

type SidebarProps = {
  collapsed: boolean;
  onToggleCollapsed?: () => void;
  onClose?: () => void;
};

export function Sidebar({ collapsed, onToggleCollapsed, onClose }: SidebarProps) {
  return (
    <nav
      aria-label="Main"
      className="flex h-full flex-col bg-sidebar text-sidebar-ink"
    >
      <div
        className={cn(
          "flex h-16 items-center gap-3 border-b border-white/10",
          collapsed ? "justify-center px-0" : "px-5",
        )}
      >
        <Logo />
        {!collapsed && (
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            Wardline
          </span>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded-md p-1.5 hover:bg-white/10"
            aria-label="Close menu"
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      <ul className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
        {primaryNav.map((item) => (
          <NavLink key={item.href} item={item} collapsed={collapsed} />
        ))}
      </ul>

      <ul className="flex flex-col gap-1 border-t border-white/10 px-3 py-3">
        {secondaryNav.map((item) => (
          <NavLink key={item.href} item={item} collapsed={collapsed} />
        ))}
        {onToggleCollapsed && (
          <li>
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={cn(
                "flex h-10 w-full items-center gap-3 rounded-md text-sm hover:bg-white/5 hover:text-white",
                collapsed ? "justify-center" : "px-3",
              )}
            >
              {collapsed ? (
                <PanelLeftOpen className="size-[18px] shrink-0" />
              ) : (
                <PanelLeftClose className="size-[18px] shrink-0" />
              )}
              {!collapsed && <span>Collapse</span>}
            </button>
          </li>
        )}
      </ul>
    </nav>
  );
}

function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname();
  const active = pathname === item.href || pathname.startsWith(item.href + "/");
  const Icon = item.icon;

  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        title={collapsed ? item.label : undefined}
        className={cn(
          "relative flex h-10 items-center gap-3 rounded-md text-sm font-medium transition-colors",
          collapsed ? "justify-center" : "px-3",
          active
            ? "bg-sidebar-active text-white"
            : "hover:bg-white/5 hover:text-white",
        )}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute inset-y-2 left-0 w-[3px] rounded-r bg-accent"
          />
        )}
        <Icon className="size-[18px] shrink-0" />
        {collapsed ? <span className="sr-only">{item.label}</span> : <span>{item.label}</span>}
      </Link>
    </li>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 28 28" className="size-7 shrink-0" aria-hidden="true">
      <rect width="28" height="28" rx="6" fill="var(--accent)" />
      <path
        d="M4 15h5l2.5-6 4 11 2.5-5H24"
        fill="none"
        stroke="var(--accent-ink)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
