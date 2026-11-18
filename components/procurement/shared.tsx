"use client";

// Pieces shared by the Procurement screens.

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Ban,
  CircleAlert,
  CircleCheck,
  Clock,
  FilePen,
  LoaderCircle,
  PackageCheck,
  PackageX,
  Send,
  ShieldCheck,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { btnPrimary, labelClass } from "@/components/billing/styles";
import {
  expiryStatus,
  poStateLabel,
  shortDate,
  stockStatusLabel,
  type PoState,
  type StockStatus,
} from "@/lib/procurement";
import { cn } from "@/lib/utils";

/* ---------- Section tabs ---------- */

const tabs = [
  { href: "/procurement", label: "Inventory", exact: true },
  { href: "/procurement/reorders", label: "Suggested reorders" },
  { href: "/procurement/orders", label: "Purchase orders" },
  { href: "/procurement/products", label: "Products" },
  { href: "/procurement/suppliers", label: "Suppliers" },
];

export function ProcurementTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Procurement" className="-mx-4 mb-6 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1">
        {tabs.map((t) => {
          const active = t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(t.href + "/");
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px flex h-10 items-center border-b-2 px-3 text-sm font-medium",
                  active ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ---------- Badges (icon + text, so status never relies on colour alone) ---------- */

const pill = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium";

const poStyles: Record<PoState, { icon: LucideIcon; className: string }> = {
  draft: { icon: FilePen, className: "bg-sunk text-muted" },
  approved: { icon: ShieldCheck, className: "bg-accent-soft text-accent" },
  sent: { icon: Send, className: "bg-warn/10 text-warn" },
  received: { icon: PackageCheck, className: "bg-good/10 text-good" },
  cancelled: { icon: Ban, className: "bg-sunk text-muted line-through decoration-1" },
};

export function PoStateBadge({ state, className }: { state: PoState; className?: string }) {
  const { icon: Icon, className: tone } = poStyles[state];
  return (
    <span className={cn(pill, tone, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {poStateLabel[state]}
    </span>
  );
}

const stockStyles: Record<StockStatus, { icon: LucideIcon; className: string }> = {
  out: { icon: PackageX, className: "bg-critical/10 text-critical" },
  reorder: { icon: CircleAlert, className: "bg-warn/10 text-warn" },
  expired: { icon: TriangleAlert, className: "bg-critical/10 text-critical" },
  expiring: { icon: Clock, className: "bg-warn/10 text-warn" },
  ok: { icon: CircleCheck, className: "bg-good/10 text-good" },
};

export function StockStatusBadge({ status }: { status: StockStatus }) {
  const { icon: Icon, className } = stockStyles[status];
  return (
    <span className={cn(pill, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {stockStatusLabel[status]}
    </span>
  );
}

/** Expiry date with a warning when it's past or close. */
export function ExpiryDate({ date, today }: { date: string | null; today: string }) {
  const s = expiryStatus(date, today);
  if (s === "none") return <span className="text-muted">No expiry</span>;
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap tabular-nums", s === "expired" ? "font-medium text-critical" : s === "soon" ? "text-warn" : "text-muted")}>
      {s === "expired" ? <TriangleAlert className="size-3.5" aria-hidden="true" /> : s === "soon" ? <Clock className="size-3.5" aria-hidden="true" /> : null}
      {shortDate(date!)}
      {s === "expired" && <span className="sr-only"> (expired)</span>}
      {s === "soon" && <span className="sr-only"> (expiring soon)</span>}
    </span>
  );
}

/* ---------- Layout bits ---------- */

export function Kpi({ label, value, detail, tone }: { label: string; value: string; detail: string; tone?: "critical" | "warn" }) {
  return (
    <div className="min-w-0 bg-surface px-4 py-4 sm:px-5">
      <dt className="truncate text-xs font-medium text-muted">{label}</dt>
      <dd className={cn("mt-1 font-display text-xl font-bold tabular-nums sm:text-2xl", tone === "critical" && "text-critical", tone === "warn" && "text-warn")}>
        {value}
      </dd>
      <dd className="mt-0.5 truncate text-xs text-muted">{detail}</dd>
    </div>
  );
}

export function Field({ label, id, hint, children, className }: { label: string; id: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line bg-surface px-6 py-16 text-center">
      <Icon className="size-10 text-muted/60" aria-hidden="true" />
      <p className="font-medium">{title}</p>
      {children}
    </div>
  );
}

/**
 * Form dialog. Closing is blocked while `pending`. `error` is shown above the buttons and
 * announced to screen readers.
 */
export function FormDialog({
  title,
  description,
  submitLabel,
  pending,
  error,
  onClose,
  onSubmit,
  wide,
  tone,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  submitLabel: string;
  pending: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: () => void;
  wide?: boolean;
  tone?: "critical";
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(o) => !o && !pending && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border border-line bg-surface shadow-xl",
            wide ? "max-w-3xl" : "max-w-md",
          )}
        >
          <form
            noValidate
            className="flex min-h-0 flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              if (!pending) onSubmit();
            }}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <Dialog.Title className="font-display text-lg font-bold tracking-tight">{title}</Dialog.Title>
                {description ? (
                  <Dialog.Description className="text-sm text-muted">{description}</Dialog.Description>
                ) : (
                  <Dialog.Description className="sr-only">{title}</Dialog.Description>
                )}
              </div>
              <Dialog.Close className="-mr-1.5 rounded-md p-1.5 text-muted hover:bg-sunk hover:text-ink" aria-label="Close" disabled={pending}>
                <X className="size-5" />
              </Dialog.Close>
            </div>
            <div className="min-h-0 overflow-y-auto px-5 py-4">{children}</div>
            {error && (
              <p role="alert" className="mx-5 mb-3 rounded-md bg-critical/10 px-3 py-2 text-sm font-medium text-critical">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
              <Dialog.Close className="h-9 rounded-md px-3 text-sm font-medium text-muted hover:bg-sunk hover:text-ink" disabled={pending}>
                Cancel
              </Dialog.Close>
              <button type="submit" className={cn(btnPrimary, tone === "critical" && "bg-critical text-white")} disabled={pending}>
                {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                {submitLabel}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
