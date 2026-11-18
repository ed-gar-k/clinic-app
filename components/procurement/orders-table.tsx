"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardList, Plus, Search } from "lucide-react";
import { btnPrimary } from "@/components/billing/styles";
import { EmptyState, PoStateBadge } from "@/components/procurement/shared";
import { formatCents, formatQty, shortDate, type PoRow, type PoState } from "@/lib/procurement";
import { cn } from "@/lib/utils";

type Filter = "open" | "all" | PoState;

const filters: { id: Filter; label: string; test: (r: PoRow) => boolean }[] = [
  { id: "open", label: "Open", test: (r) => r.state === "draft" || r.state === "approved" || r.state === "sent" },
  { id: "draft", label: "Drafts", test: (r) => r.state === "draft" },
  { id: "approved", label: "Approved", test: (r) => r.state === "approved" },
  { id: "sent", label: "Sent", test: (r) => r.state === "sent" },
  { id: "received", label: "Received", test: (r) => r.state === "received" },
  { id: "cancelled", label: "Cancelled", test: (r) => r.state === "cancelled" },
  { id: "all", label: "All", test: () => true },
];

const th = "px-4 py-2.5 font-medium";
const td = "px-4 py-3";

export function OrdersTable({ rows, clinicName, today }: { rows: PoRow[]; clinicName: string; today: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("open");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const test = filters.find((f) => f.id === filter)!.test;
    return rows.filter((r) => test(r) && (!q || r.number.toLowerCase().includes(q) || r.supplierName.toLowerCase().includes(q)));
  }, [rows, query, filter]);

  if (!rows.length) {
    return (
      <EmptyState icon={ClipboardList} title={`No purchase orders at ${clinicName} yet.`}>
        <p className="max-w-sm text-sm text-muted">Start from the suggested reorders, or create an order by hand.</p>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          <Link href="/procurement/reorders" className="inline-flex h-9 items-center rounded-md border border-line bg-surface px-3.5 text-sm font-semibold hover:bg-sunk">
            Suggested reorders
          </Link>
          <Link href="/procurement/orders/new" className={btnPrimary}>
            <Plus className="size-4" aria-hidden="true" /> New purchase order
          </Link>
        </div>
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:max-w-xs">
          <label htmlFor="po-search" className="sr-only">
            Search purchase orders
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="po-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="PO number or supplier"
            className="h-10 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>
        <div role="radiogroup" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm",
                filter === f.id ? "border-accent bg-accent-soft font-medium text-accent" : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {f.label}
              <span className="tabular-nums opacity-70">{rows.filter(f.test).length}</span>
            </button>
          ))}
        </div>
        <Link href="/procurement/orders/new" className={cn(btnPrimary, "sm:ml-auto")}>
          <Plus className="size-4" aria-hidden="true" /> New purchase order
        </Link>
      </div>

      <div className="overflow-auto rounded-xl border border-line bg-surface shadow-sm">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <caption className="sr-only">Purchase orders. Select a row to open the order.</caption>
          <thead className="border-b border-line bg-sunk text-xs text-muted">
            <tr>
              <th scope="col" className={th}>
                Order
              </th>
              <th scope="col" className={th}>
                Supplier
              </th>
              <th scope="col" className={th}>
                Ordered
              </th>
              <th scope="col" className={th}>
                Expected
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                Lines
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                Total
              </th>
              <th scope="col" className={th}>
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((r) => {
              const late = r.state === "sent" && r.expectedDate !== null && r.expectedDate < today;
              return (
                <tr
                  key={r.id}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("a")) return;
                    router.push(`/procurement/orders/${r.id}`);
                  }}
                  className="cursor-pointer hover:bg-sunk/60"
                >
                  <td className={td}>
                    <Link href={`/procurement/orders/${r.id}`} className="whitespace-nowrap font-mono text-xs font-medium text-ink hover:text-accent hover:underline">
                      {r.number}
                    </Link>
                  </td>
                  <td className={cn(td, "font-medium")}>{r.supplierName}</td>
                  <td className={cn(td, "whitespace-nowrap tabular-nums text-muted")}>{shortDate(r.orderDate)}</td>
                  <td className={cn(td, "whitespace-nowrap tabular-nums", late ? "font-medium text-critical" : "text-muted")}>
                    {r.expectedDate ? shortDate(r.expectedDate) : "—"}
                    {late && <span className="ml-1 text-xs">(late)</span>}
                  </td>
                  <td className={cn(td, "text-right tabular-nums text-muted")}>
                    {r.lineCount} <span className="text-xs">· {formatQty(r.units)} units</span>
                  </td>
                  <td className={cn(td, "text-right tabular-nums")}>{formatCents(r.totalCents)}</td>
                  <td className={td}>
                    <PoStateBadge state={r.state} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {visible.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
            <ClipboardList className="size-8 text-muted/60" aria-hidden="true" />
            <p className="font-medium">No orders match {query ? <>“{query}”</> : "this filter"}.</p>
          </div>
        )}
      </div>
    </div>
  );
}
