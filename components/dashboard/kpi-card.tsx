import { Minus, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import type { Trend } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

type KpiCardProps = {
  label: string;
  value: string;
  icon: LucideIcon;
  detail: string;
  trend: Trend;
  emphasis?: "attention";
};

export function KpiCard({ label, value, icon: Icon, detail, trend, emphasis }: KpiCardProps) {
  const TrendIcon =
    trend.direction === "up" ? TrendingUp : trend.direction === "down" ? TrendingDown : Minus;

  return (
    <article
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-lg border bg-surface p-5",
        emphasis === "attention" ? "border-warn/50" : "border-line",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-muted">{label}</h2>
        <span className="grid size-8 place-items-center rounded-md bg-accent-soft text-accent">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="font-display text-3xl font-bold tracking-tight tabular-nums">{value}</p>
      <div className="flex flex-col gap-1.5 text-xs">
        <span
          className={cn(
            "inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 font-medium",
            trend.good ? "bg-good/10 text-good" : "bg-warn/10 text-warn",
          )}
        >
          <TrendIcon className="size-3.5" aria-hidden="true" />
          {trend.label}
        </span>
        <span className="text-muted">{detail}</span>
      </div>
    </article>
  );
}
