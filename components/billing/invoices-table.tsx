"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, FileText, Plus, Search } from "lucide-react";
import { StatusBadge } from "@/components/billing/status-badge";
import { formatCents, formatDate, type InvoiceRow, type Provider } from "@/lib/billing";
import { cn } from "@/lib/utils";

type Row = InvoiceRow & { patientName: string; mrn: string };
type Filter = "all" | "open" | "overdue" | "paid" | "draft" | "void";
type SortKey = "number" | "issueDate" | "dueDate" | "total" | "balance";

const filters: { id: Filter; label: string; test: (r: Row) => boolean }[] = [
  { id: "all", label: "All", test: (r) => r.status !== "void" },
  { id: "open", label: "Open", test: (r) => r.status === "unpaid" || r.status === "partial" || r.status === "overdue" },
  { id: "overdue", label: "Overdue", test: (r) => r.status === "overdue" },
  { id: "paid", label: "Paid", test: (r) => r.status === "paid" },
  { id: "draft", label: "Drafts", test: (r) => r.status === "draft" },
  { id: "void", label: "Void", test: (r) => r.status === "void" },
];

const PAGE_SIZE = 25;
const shortDate = (d: string) => formatDate(d, { day: "numeric", month: "short", year: "numeric" });
const th = "px-4 py-2.5 font-medium";
const td = "px-4 py-3";

export function InvoicesTable({
  rows: input,
  providers,
  today,
  clinicName,
}: {
  rows: InvoiceRow[];
  providers: Provider[];
  today: string;
  clinicName: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [doctor, setDoctor] = useState("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "issueDate", dir: -1 });
  const [page, setPage] = useState(0);

  const providerName = useMemo(() => Object.fromEntries(providers.map((p) => [p.id, p.name])), [providers]);
  const rows = useMemo<Row[]>(
    () => input.map((r) => ({ ...r, patientName: r.patient?.name ?? "Unknown patient", mrn: r.patient?.mrn ?? "" })),
    [input],
  );

  const kpis = useMemo(() => {
    const open = rows.filter((r) => r.status === "unpaid" || r.status === "partial" || r.status === "overdue");
    const overdue = rows.filter((r) => r.status === "overdue");
    const month = today.slice(0, 7);
    const collected = rows
      .filter((r) => r.state === "issued")
      .flatMap((r) => r.payments)
      .filter((p) => p.date.startsWith(month))
      .reduce((s, p) => s + p.amountCents, 0);
    return {
      outstanding: open.reduce((s, r) => s + r.totals.balance, 0),
      openCount: open.length,
      overdue: overdue.reduce((s, r) => s + r.totals.balance, 0),
      overdueCount: overdue.length,
      collected,
      drafts: rows.filter((r) => r.status === "draft").length,
    };
  }, [rows, today]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const test = filters.find((f) => f.id === filter)!.test;
    const list = rows.filter(
      (r) =>
        test(r) &&
        (doctor === "all" || (doctor === "none" ? !r.providerId : r.providerId === doctor)) &&
        (!q || r.number.toLowerCase().includes(q) || r.patientName.toLowerCase().includes(q) || r.mrn.toLowerCase().includes(q)),
    );
    const val = (r: Row): string | number =>
      sort.key === "total" ? r.totals.total : sort.key === "balance" ? r.totals.balance : sort.key === "number" ? r.number : r[sort.key];
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return ((x < y ? -1 : x > y ? 1 : 0) || a.number.localeCompare(b.number)) * sort.dir;
    });
  }, [rows, query, filter, doctor, sort]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = visible.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  const toggleSort = (key: SortKey) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "number" ? 1 : -1 }));
    setPage(0);
  };
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(0);
  };

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line shadow-sm lg:grid-cols-4">
        <Kpi label="Outstanding" value={formatCents(kpis.outstanding)} detail={`${kpis.openCount} open ${kpis.openCount === 1 ? "invoice" : "invoices"}`} />
        <Kpi label="Overdue" value={formatCents(kpis.overdue)} detail={`${kpis.overdueCount} past due date`} tone={kpis.overdue > 0 ? "critical" : undefined} />
        <Kpi label={`Collected in ${formatDate(today, { month: "long" })}`} value={formatCents(kpis.collected)} detail="Insurance and patient payments" />
        <Kpi label="Drafts" value={String(kpis.drafts)} detail={kpis.drafts === 1 ? "Invoice not yet issued" : "Invoices not yet issued"} />
      </dl>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line bg-surface px-6 py-16 text-center">
          <FileText className="size-10 text-muted/60" aria-hidden="true" />
          <p className="font-medium">No invoices at {clinicName} yet.</p>
          <p className="max-w-sm text-sm text-muted">Invoices you create here are saved to this clinic. Switch clinic from the top bar to see another clinic&apos;s billing.</p>
          <Link href="/billing/new" className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-sm font-semibold text-accent-ink hover:opacity-90">
            <Plus className="size-4" aria-hidden="true" /> New invoice
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:max-w-xs">
              <label htmlFor="invoice-search" className="sr-only">
                Search invoices
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                id="invoice-search"
                type="search"
                value={query}
                onChange={(e) => reset(setQuery)(e.target.value)}
                placeholder="Invoice no., patient or MRN"
                className="h-10 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>
            <div>
              <label htmlFor="invoice-doctor" className="sr-only">
                Doctor
              </label>
              <select
                id="invoice-doctor"
                value={doctor}
                onChange={(e) => reset(setDoctor)(e.target.value)}
                className="h-10 max-w-full rounded-md border border-line bg-surface px-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              >
                <option value="all">All doctors</option>
                {providers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
                <option value="none">Not assigned</option>
              </select>
            </div>
            <div role="radiogroup" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
              {filters.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={filter === f.id}
                  onClick={() => reset(setFilter)(f.id)}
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
          </div>

          <div className="max-h-[70vh] overflow-auto rounded-xl border border-line bg-surface shadow-sm">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <caption className="sr-only">Invoices. Select a row to open the invoice.</caption>
              <thead className="sticky top-0 z-10 border-b border-line bg-sunk text-xs text-muted">
                <tr>
                  <SortHeader label="Invoice" k="number" sort={sort} onSort={toggleSort} />
                  <th scope="col" className={th}>
                    Patient
                  </th>
                  <th scope="col" className={th}>
                    Doctor
                  </th>
                  <SortHeader label="Issued" k="issueDate" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Due" k="dueDate" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Total" k="total" sort={sort} onSort={toggleSort} align="right" />
                  <SortHeader label="Balance" k="balance" sort={sort} onSort={toggleSort} align="right" />
                  <th scope="col" className={th}>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((r) => (
                  <tr
                    key={r.id}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a")) return;
                      router.push(`/billing/${r.id}`);
                    }}
                    className="cursor-pointer hover:bg-sunk/60"
                  >
                    <td className={td}>
                      <Link href={`/billing/${r.id}`} className="whitespace-nowrap font-mono text-xs font-medium text-ink hover:text-accent hover:underline">
                        {r.number}
                      </Link>
                    </td>
                    <td className={td}>
                      <div className="font-medium">{r.patientName}</div>
                      <div className="font-mono text-xs text-muted">{r.mrn}</div>
                    </td>
                    <td className={cn(td, "whitespace-nowrap", !r.providerId && "text-muted")}>
                      {r.providerId ? (providerName[r.providerId] ?? "Former staff member") : "—"}
                    </td>
                    <td className={cn(td, "whitespace-nowrap tabular-nums text-muted")}>{shortDate(r.issueDate)}</td>
                    <td className={cn(td, "whitespace-nowrap tabular-nums", r.status === "overdue" ? "font-medium text-critical" : "text-muted")}>
                      {r.status === "draft" || r.status === "void" ? "—" : shortDate(r.dueDate)}
                    </td>
                    <td className={cn(td, "text-right tabular-nums")}>{formatCents(r.totals.total)}</td>
                    <td className={cn(td, "text-right tabular-nums", r.totals.balance > 0 && r.state === "issued" ? "font-semibold" : "text-muted")}>
                      {r.state === "issued" ? formatCents(r.totals.balance) : "—"}
                    </td>
                    <td className={td}>
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visible.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
                <FileText className="size-8 text-muted/60" aria-hidden="true" />
                <p className="font-medium">No invoices match {query ? <>“{query}”</> : "these filters"}.</p>
                <p className="text-sm text-muted">Try a different search, status or doctor.</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm tabular-nums text-muted">
            <p>
              {visible.length === 0
                ? "No results"
                : `${current * PAGE_SIZE + 1}–${Math.min((current + 1) * PAGE_SIZE, visible.length)} of ${visible.length} invoices`}
            </p>
            {pages > 1 && (
              <nav aria-label="Pages" className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={current === 0}
                  onClick={() => setPage(current - 1)}
                  className="h-8 rounded-md border border-line bg-surface px-3 font-medium text-ink hover:bg-sunk disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="px-2">
                  Page {current + 1} of {pages}
                </span>
                <button
                  type="button"
                  disabled={current >= pages - 1}
                  onClick={() => setPage(current + 1)}
                  className="h-8 rounded-md border border-line bg-surface px-3 font-medium text-ink hover:bg-sunk disabled:opacity-40"
                >
                  Next
                </button>
              </nav>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, detail, tone }: { label: string; value: string; detail: string; tone?: "critical" }) {
  return (
    <div className="min-w-0 bg-surface px-4 py-4 sm:px-5">
      <dt className="truncate text-xs font-medium text-muted">{label}</dt>
      <dd className={cn("mt-1 font-display text-xl font-bold tabular-nums sm:text-2xl", tone === "critical" && "text-critical")}>{value}</dd>
      <dd className="mt-0.5 truncate text-xs text-muted">{detail}</dd>
    </div>
  );
}

function SortHeader({
  label,
  k,
  sort,
  onSort,
  align,
}: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; dir: 1 | -1 };
  onSort: (k: SortKey) => void;
  align?: "right";
}) {
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={cn(th, align === "right" && "text-right")}>
      <button type="button" onClick={() => onSort(k)} className={cn("inline-flex items-center gap-1 hover:text-ink", active && "text-ink")}>
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    </th>
  );
}
