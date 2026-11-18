"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, CircleAlert, Search } from "lucide-react";
import { doctorById, formatDate, formatTime } from "@/lib/clinic-data";
import type { PatientRow } from "@/lib/patient-record";
import { cn, formatMoney } from "@/lib/utils";

type Filter = "all" | "upcoming" | "balance" | "allergies" | "inactive";
type SortKey = "name" | "lastVisit" | "nextAppointment" | "balance";

const filters: { id: Filter; label: string; test: (r: PatientRow) => boolean }[] = [
  { id: "all", label: "All active", test: (r) => r.status === "active" },
  { id: "upcoming", label: "Upcoming visit", test: (r) => r.status === "active" && r.nextAppointment !== null },
  { id: "balance", label: "Balance due", test: (r) => r.balance > 0 },
  { id: "allergies", label: "Allergies", test: (r) => r.allergies.length > 0 },
  { id: "inactive", label: "Inactive", test: (r) => r.status === "inactive" },
];

const PAGE_SIZE = 25;

const shortDate = (d: string) => formatDate(d, { day: "numeric", month: "short", year: "numeric" });

export function PatientsTable({ rows }: { rows: PatientRow[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "name", dir: 1 });
  const [page, setPage] = useState(0);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    const test = filters.find((f) => f.id === filter)!.test;
    const list = rows.filter(
      (r) =>
        test(r) &&
        (!q ||
          r.name.toLowerCase().includes(q) ||
          r.mrn.toLowerCase().includes(q) ||
          (digits.length >= 3 && r.phone.replace(/\D/g, "").includes(digits))),
    );
    const val = (r: PatientRow) =>
      sort.key === "name"
        ? `${r.lastName} ${r.firstName}`
        : sort.key === "lastVisit"
          ? (r.lastVisit ?? "")
          : sort.key === "nextAppointment"
            ? r.nextAppointment
              ? `${r.nextAppointment.date}${String(r.nextAppointment.start).padStart(4, "0")}`
              : "9999"
            : r.balance;
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, query, filter, sort]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = visible.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" || key === "nextAppointment" ? 1 : -1 }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <label htmlFor="patient-search" className="sr-only">
            Search patients
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="patient-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Name, MRN or phone"
            className="h-10 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>
        <div role="radiogroup" aria-label="Filter patients" className="flex flex-wrap gap-1.5">
          {filters.map((f) => {
            const n = rows.filter(f.test).length;
            return (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={filter === f.id}
                onClick={() => {
                  setFilter(f.id);
                  setPage(0);
                }}
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm",
                  filter === f.id ? "border-accent bg-accent-soft font-medium text-accent" : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {f.label}
                <span className="tabular-nums opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[56rem] text-left text-sm">
          <caption className="sr-only">Patients. Select a row to open the patient record.</caption>
          <thead className="border-b border-line bg-sunk/60 text-xs text-muted">
            <tr>
              <SortHeader label="Patient" k="name" sort={sort} onSort={toggleSort} />
              <th scope="col" className="px-4 py-2.5 font-medium">Age · Sex</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Phone</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Primary doctor</th>
              <SortHeader label="Last visit" k="lastVisit" sort={sort} onSort={toggleSort} />
              <SortHeader label="Next appointment" k="nextAppointment" sort={sort} onSort={toggleSort} />
              <SortHeader label="Balance" k="balance" sort={sort} onSort={toggleSort} align="right" />
              <th scope="col" className="px-4 py-2.5 font-medium">Alerts</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((r) => {
              const doc = doctorById[r.doctorId];
              return (
                <tr
                  key={r.id}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("a")) return;
                    router.push(`/patients/${r.id}`);
                  }}
                  className="cursor-pointer hover:bg-sunk/60"
                >
                  <td className="px-4 py-3">
                    <Link href={`/patients/${r.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                      {r.lastName}, {r.firstName}
                    </Link>
                    <div className="font-mono text-xs text-muted">{r.mrn}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {r.age} · {r.sex[0]}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted">{r.phone}</td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2">
                      <span className="size-2 rounded-full" style={{ background: `var(--doc-${doc.color})` }} aria-hidden="true" />
                      {doc.short}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted">{r.lastVisit ? shortDate(r.lastVisit) : "None"}</td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                    {r.nextAppointment ? (
                      <>
                        {formatDate(r.nextAppointment.date, { weekday: "short", day: "numeric", month: "short" })}
                        <span className="text-muted"> · {formatTime(r.nextAppointment.start)}</span>
                      </>
                    ) : (
                      <span className="text-muted">None booked</span>
                    )}
                  </td>
                  <td className={cn("px-4 py-3 text-right tabular-nums", r.balance > 0 ? "font-medium" : "text-muted")}>
                    {formatMoney(r.balance)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap gap-1">
                      {r.status === "inactive" && <Chip>Inactive</Chip>}
                      {!r.insurance && <Chip>Self-pay</Chip>}
                      {r.allergies.map((a) => (
                        <Chip key={a.substance} tone={a.severity === "severe" ? "critical" : "warn"}>
                          {a.severity === "severe" && <CircleAlert className="size-3" aria-hidden="true" />}
                          {a.substance}
                        </Chip>
                      ))}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {visible.length === 0 && (
          <p className="px-4 py-12 text-center text-sm text-muted">
            No patients match {query ? <>“{query}”</> : "this filter"}.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted tabular-nums">
        <p>
          {visible.length === 0
            ? "No results"
            : `${current * PAGE_SIZE + 1}–${Math.min((current + 1) * PAGE_SIZE, visible.length)} of ${visible.length} patients`}
        </p>
        {pages > 1 && (
          <nav aria-label="Pages" className="flex items-center gap-1">
            <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)} className="h-8 rounded-md border border-line bg-surface px-3 font-medium text-ink hover:bg-sunk disabled:opacity-40">
              Previous
            </button>
            <span className="px-2">
              Page {current + 1} of {pages}
            </span>
            <button type="button" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} className="h-8 rounded-md border border-line bg-surface px-3 font-medium text-ink hover:bg-sunk disabled:opacity-40">
              Next
            </button>
          </nav>
        )}
      </div>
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
    <th scope="col" aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={cn("px-4 py-2.5 font-medium", align === "right" && "text-right")}>
      <button type="button" onClick={() => onSort(k)} className={cn("inline-flex items-center gap-1 hover:text-ink", active && "text-ink")}>
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    </th>
  );
}

export function Chip({ children, tone }: { children: React.ReactNode; tone?: "critical" | "warn" | "good" | "accent" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        tone === "critical" && "bg-critical/10 text-critical",
        tone === "warn" && "bg-warn/10 text-warn",
        tone === "good" && "bg-good/10 text-good",
        tone === "accent" && "bg-accent-soft text-accent",
        !tone && "bg-sunk text-muted",
      )}
    >
      {children}
    </span>
  );
}
