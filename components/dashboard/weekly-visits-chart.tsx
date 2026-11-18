"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { useSyncExternalStore } from "react";
import { weeklyVisits } from "@/lib/mock-data";

const REDUCED = "(prefers-reduced-motion: reduce)";
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(REDUCED);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

type TooltipValueType = number | string | ReadonlyArray<number | string>;

type Row = (typeof weeklyVisits)[number];

const total = (k: "current" | "previous") => weeklyVisits.reduce((s, d) => s + d[k], 0);

export function WeeklyVisitsChart() {
  const current = total("current");
  const previous = total("previous");
  const animate = !usePrefersReducedMotion();
  const change = Math.round(((current - previous) / previous) * 100);

  return (
    <section className="rounded-lg border border-line bg-surface p-5" aria-labelledby="weekly-visits-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="weekly-visits-title" className="font-display text-lg font-bold tracking-tight">
            Weekly visits
          </h2>
          <p className="text-sm text-muted">Last 7 days, compared with the same days a week earlier</p>
        </div>
        <div className="sm:text-right">
          <p className="font-display text-2xl font-bold tabular-nums">{current}</p>
          <p className="text-xs text-muted">
            visits ·{" "}
            <span className={change >= 0 ? "text-good" : "text-warn"}>
              {change >= 0 ? "+" : ""}
              {change}% vs prior week
            </span>
          </p>
        </div>
      </div>

      <ul className="mt-4 flex gap-5 text-xs text-muted" aria-label="Legend">
        <li className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm bg-[var(--chart-current)]" aria-hidden="true" />
          This week
        </li>
        <li className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm bg-[var(--chart-previous)]" aria-hidden="true" />
          Previous week
        </li>
      </ul>

      <div className="mt-2 h-72" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={weeklyVisits} barGap={2} barCategoryGap="28%" margin={{ top: 12, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="day"
              tickLine={false}
              axisLine={{ stroke: "var(--line)" }}
              tick={{ fill: "var(--muted)", fontSize: 12 }}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 12 }}
              width={44}
            />
            <Tooltip
              cursor={{ fill: "var(--sunk)" }}
              content={(props) => <VisitsTooltip {...props} />}
            />
            <Bar dataKey="previous" name="Previous week" fill="var(--chart-previous)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={animate} />
            <Bar dataKey="current" name="This week" fill="var(--chart-current)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={animate} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted">Clinic closed Sundays. Today&apos;s count is still in progress.</p>

      <table className="sr-only">
        <caption>Visits per day, this week and previous week</caption>
        <thead>
          <tr><th scope="col">Day</th><th scope="col">This week</th><th scope="col">Previous week</th></tr>
        </thead>
        <tbody>
          {weeklyVisits.map((d) => (
            <tr key={d.date}>
              <th scope="row">{d.day} {d.date}</th>
              <td>{d.current}</td>
              <td>{d.previous}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function VisitsTooltip({ active, payload }: TooltipContentProps<TooltipValueType, number | string>) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as Row & { partial?: boolean };
  const diff = row.current - row.previous;

  return (
    <div className="min-w-44 rounded-md border border-line bg-surface px-3 py-2.5 text-xs text-ink shadow-lg shadow-black/10">
      <p className="mb-1.5 font-medium">
        {row.day} {row.date}
        {row.partial && <span className="ml-1 text-muted">(so far)</span>}
      </p>
      <dl className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1">
        <span className="size-2 rounded-sm bg-[var(--chart-current)]" />
        <dt className="text-muted">This week</dt>
        <dd className="text-right font-medium tabular-nums">{row.current}</dd>
        <span className="size-2 rounded-sm bg-[var(--chart-previous)]" />
        <dt className="text-muted">Previous week</dt>
        <dd className="text-right font-medium tabular-nums">{row.previous}</dd>
      </dl>
      {row.previous > 0 && (
        <p className="mt-1.5 border-t border-line pt-1.5 text-muted tabular-nums">
          {diff >= 0 ? "+" : ""}
          {diff} visits
        </p>
      )}
    </div>
  );
}
