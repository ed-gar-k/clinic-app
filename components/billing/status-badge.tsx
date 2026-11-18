import { Ban, CircleAlert, CircleCheck, CircleDashed, CircleDot, FilePen, type LucideIcon } from "lucide-react";
import { statusLabel, type InvoiceStatus } from "@/lib/billing";
import { cn } from "@/lib/utils";

const styles: Record<InvoiceStatus, { icon: LucideIcon; className: string }> = {
  draft: { icon: FilePen, className: "bg-sunk text-muted" },
  unpaid: { icon: CircleDot, className: "bg-accent-soft text-accent" },
  partial: { icon: CircleDashed, className: "bg-warn/10 text-warn" },
  paid: { icon: CircleCheck, className: "bg-good/10 text-good" },
  overdue: { icon: CircleAlert, className: "bg-critical/10 text-critical" },
  void: { icon: Ban, className: "bg-sunk text-muted line-through decoration-1" },
};

/** Payment status pill. Icon + text, so status never relies on colour alone. */
export function StatusBadge({ status, className }: { status: InvoiceStatus; className?: string }) {
  const { icon: Icon, className: tone } = styles[status];
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", tone, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {statusLabel[status]}
    </span>
  );
}
