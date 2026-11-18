// Shared Billing class names. Kept here (not imported from the appointment dialog) so the
// Billing bundle doesn't pull in the mock scheduling data.
import { cn } from "@/lib/utils";

export const fieldClass =
  "h-10 w-full rounded-md border border-line bg-bg px-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60";
export const labelClass = "text-xs font-medium text-muted";
export const card = "rounded-xl border border-line bg-surface shadow-sm";
export const btn = "inline-flex h-9 items-center justify-center gap-1.5 rounded-md px-3.5 text-sm font-semibold disabled:opacity-50";
export const btnPrimary = cn(btn, "bg-accent text-accent-ink hover:opacity-90");
export const btnSecondary = cn(btn, "border border-line bg-surface text-ink hover:bg-sunk");
