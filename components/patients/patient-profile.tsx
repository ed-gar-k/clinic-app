"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import * as Tabs from "@radix-ui/react-tabs";
import { ArrowDown, ArrowLeft, ArrowUp, CalendarPlus, CircleAlert, Minus, PenLine } from "lucide-react";
import { doctorById, formatDate, formatTime, statusLabel, visitTypeLabel } from "@/lib/clinic-data";
import type { Bill, LabPanel, LabResult, PatientRecord } from "@/lib/patient-record";
import { StatusBadge } from "@/components/billing/status-badge";
import { cn, formatMoney } from "@/lib/utils";
import { Chip } from "./patients-table";

const TABS = ["overview", "visits", "notes", "prescriptions", "labs", "bills"] as const;
type Tab = (typeof TABS)[number];

/* The selected tab lives in the URL hash so it survives reloads and can be linked to. */
const hashListeners = new Set<() => void>();
function subscribeHash(cb: () => void) {
  hashListeners.add(cb);
  window.addEventListener("hashchange", cb);
  return () => {
    hashListeners.delete(cb);
    window.removeEventListener("hashchange", cb);
  };
}
function useHashTab(): [Tab, (t: string) => void] {
  const raw = useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1), () => "");
  const tab = (TABS as readonly string[]).includes(raw) ? (raw as Tab) : "overview";
  const set = (t: string) => {
    history.replaceState(null, "", t === "overview" ? window.location.pathname : `#${t}`);
    hashListeners.forEach((l) => l());
  };
  return [tab, set];
}

const longDate = (d: string) => formatDate(d, { day: "numeric", month: "short", year: "numeric" });

export function PatientProfile({ record }: { record: PatientRecord }) {
  const { patient: p, age, visits, notes, prescriptions, labs, bills, balance } = record;
  const [tab, setTab] = useHashTab();
  const doctor = doctorById[p.primaryDoctorId];
  const activeRx = prescriptions.filter((r) => r.status === "active");
  const latestLabs = latestPanels(labs);
  const abnormal = latestLabs.flatMap((l) => l.results.filter((r) => r.flag).map((r) => ({ ...r, panel: l })));

  const tabs: { id: Tab; label: string; count?: string; alert?: boolean }[] = [
    { id: "overview", label: "Overview" },
    { id: "visits", label: "Visits", count: String(visits.length) },
    { id: "notes", label: "Notes", count: String(notes.length) },
    { id: "prescriptions", label: "Prescriptions", count: String(activeRx.length) },
    { id: "labs", label: "Lab results", count: abnormal.length ? `${abnormal.length} flagged` : undefined, alert: abnormal.length > 0 },
    { id: "bills", label: "Bills", count: balance > 0 ? formatMoney(balance) : undefined, alert: balance > 0 },
  ];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <Link href="/patients" className="flex w-fit items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Patients
      </Link>

      {/* Identity banner: the details a clinician checks before anything else. */}
      <header className="flex flex-col gap-5 rounded-lg border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start gap-4">
          <span
            className="grid size-14 shrink-0 place-items-center rounded-full font-display text-lg font-bold"
            style={{ background: `color-mix(in oklab, var(--doc-${doctor.color}) 16%, var(--surface))`, color: `var(--doc-${doctor.color})` }}
            aria-hidden="true"
          >
            {p.firstName[0]}
            {p.lastName[0]}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-balance sm:text-3xl">
                {p.firstName} {p.lastName}
              </h1>
              {p.status === "inactive" && <Chip>Inactive</Chip>}
            </div>
            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
              <span className="font-mono">{p.mrn}</span>
              <span>
                {age} y · {p.sex}
              </span>
              <span>DOB {longDate(p.dob)}</span>
              <span>Blood {p.bloodType}</span>
            </p>
          </div>
          <Link
            href={`/appointments?new=${p.id}`}
            className="flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-sm font-semibold text-accent-ink hover:opacity-90"
          >
            <CalendarPlus className="size-4" aria-hidden="true" />
            Book appointment
          </Link>
        </div>

        <div className="flex flex-wrap gap-2" aria-label="Allergies">
          {p.allergies.length === 0 ? (
            <Chip tone="good">No known allergies</Chip>
          ) : (
            p.allergies.map((a) => (
              <span
                key={a.substance}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm",
                  a.severity === "severe" ? "border-critical/40 bg-critical/10 text-critical" : "border-warn/40 bg-warn/10 text-warn",
                )}
              >
                <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold">Allergy: {a.substance}</strong> · {a.reaction} ({a.severity})
                </span>
              </span>
            ))
          )}
        </div>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-line pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Primary doctor">
            {doctor.name}
            <span className="block text-xs text-muted">{doctor.specialty}</span>
          </Meta>
          <Meta label="Phone">
            <span className="tabular-nums">{p.phone}</span>
            {p.email && <span className="block truncate text-xs text-muted">{p.email}</span>}
          </Meta>
          <Meta label="Insurance">{p.insurance ?? "Self-pay"}</Meta>
          <Meta label="Next appointment">
            {record.upcoming[0] ? (
              <>
                {formatDate(record.upcoming[0].date, { weekday: "short", day: "numeric", month: "short" })}, {formatTime(record.upcoming[0].start)}
                <span className="block text-xs text-muted">
                  {visitTypeLabel[record.upcoming[0].type]} · {doctorById[record.upcoming[0].doctorId].short}
                </span>
              </>
            ) : (
              <span className="text-muted">None booked</span>
            )}
          </Meta>
        </dl>
      </header>

      <Tabs.Root value={tab} onValueChange={setTab} className="flex flex-col gap-5">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Tabs.List aria-label="Patient record" className="flex min-w-max gap-1 border-b border-line">
            {tabs.map((t) => (
              <Tabs.Trigger
                key={t.id}
                value={t.id}
                className="relative -mb-px flex h-11 items-center gap-2 border-b-2 border-transparent px-3 text-sm font-medium text-muted hover:text-ink data-[state=active]:border-accent data-[state=active]:text-ink"
              >
                {t.label}
                {t.count && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
                      t.alert ? "bg-critical/10 text-critical" : "bg-sunk text-muted",
                    )}
                  >
                    {t.count}
                  </span>
                )}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </div>

        <Tabs.Content value="overview" className="focus:outline-none">
          <Overview record={record} abnormal={abnormal} goTo={setTab} />
        </Tabs.Content>
        <Tabs.Content value="visits" className="focus:outline-none">
          <Visits record={record} />
        </Tabs.Content>
        <Tabs.Content value="notes" className="focus:outline-none">
          <Notes record={record} />
        </Tabs.Content>
        <Tabs.Content value="prescriptions" className="focus:outline-none">
          <Prescriptions record={record} />
        </Tabs.Content>
        <Tabs.Content value="labs" className="focus:outline-none">
          <Labs labs={labs} />
        </Tabs.Content>
        <Tabs.Content value="bills" className="focus:outline-none">
          <Bills bills={bills} insurance={p.insurance} />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

/* ---------- Building blocks ---------- */

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}

function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-lg border border-line bg-surface", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="font-display text-base font-bold tracking-tight">{title}</h2>
        {action}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </section>
  );
}

function TableWrap({ children, minWidth = "48rem" }: { children: React.ReactNode; minWidth?: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full text-left text-sm" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

const th = "px-4 py-2.5 text-xs font-medium text-muted";
const td = "px-4 py-3 align-top";

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line bg-surface px-4 py-12 text-center text-sm text-muted">{children}</p>;
}

/* ---------- Overview ---------- */

function Overview({
  record,
  abnormal,
  goTo,
}: {
  record: PatientRecord;
  abnormal: (LabResult & { panel: LabPanel })[];
  goTo: (t: Tab) => void;
}) {
  const { visits, problems, prescriptions, balance, bills } = record;
  const last = visits[0];
  const prev = visits[1];
  const active = prescriptions.filter((r) => r.status === "active");
  const open = bills.filter((b) => b.status !== "paid");
  const overdue = bills.filter((b) => b.status === "overdue").length;
  const linkBtn = "text-sm font-medium text-accent hover:underline";

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Panel title="Latest vitals" className="lg:col-span-2" action={last && <span className="text-xs text-muted">{longDate(last.date)}</span>}>
        {last ? (
          <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-5">
            <Vital label="Blood pressure" value={`${last.vitals.systolic}/${last.vitals.diastolic}`} unit="mmHg" flag={last.vitals.systolic >= 140 || last.vitals.diastolic >= 90} prev={prev && last.vitals.systolic - prev.vitals.systolic} />
            <Vital label="Heart rate" value={String(last.vitals.heartRate)} unit="/min" />
            <Vital label="Temperature" value={last.vitals.tempC.toFixed(1)} unit="°C" flag={last.vitals.tempC >= 38} />
            <Vital label="Weight" value={last.vitals.weightKg.toFixed(1)} unit="kg" prev={prev && Math.round((last.vitals.weightKg - prev.vitals.weightKg) * 10) / 10} />
            <Vital
              label="BMI"
              value={(last.vitals.weightKg / (record.patient.heightCm / 100) ** 2).toFixed(1)}
              unit={`${record.patient.heightCm} cm`}
              flag={record.age >= 18 && last.vitals.weightKg / (record.patient.heightCm / 100) ** 2 >= 30}
            />
          </dl>
        ) : (
          <p className="px-4 py-6 text-sm text-muted">No visits recorded yet.</p>
        )}
      </Panel>

      <Panel title="Balance" action={<button type="button" className={linkBtn} onClick={() => goTo("bills")}>View bills</button>}>
        <div className="flex flex-col gap-1 px-4 py-4">
          <p className={cn("font-display text-3xl font-bold tabular-nums", balance > 0 ? "text-ink" : "text-good")}>{formatMoney(balance)}</p>
          <p className="text-sm text-muted">
            {balance === 0 ? "Nothing owed." : `${open.length} open ${open.length === 1 ? "invoice" : "invoices"}`}
            {overdue > 0 && <span className="font-medium text-critical"> · {overdue} overdue</span>}
          </p>
        </div>
      </Panel>

      <Panel title="Problem list">
        <ul className="divide-y divide-line">
          {problems.map((pr) => (
            <li key={pr.key} className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="font-medium">{pr.label}</span>
                <span className="block text-xs text-muted">Since {formatDate(pr.since, { month: "short", year: "numeric" })}</span>
              </span>
              <span className="shrink-0 font-mono text-xs text-muted">{pr.code}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Active medications" action={<button type="button" className={linkBtn} onClick={() => goTo("prescriptions")}>All</button>}>
        {active.length ? (
          <ul className="divide-y divide-line">
            {active.map((rx) => (
              <li key={rx.id} className="px-4 py-2.5 text-sm">
                <span className="font-medium">{rx.drug}</span> <span className="text-muted">{rx.strength}</span>
                <span className="block text-xs text-muted">{rx.sig}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-4 text-sm text-muted">No active prescriptions.</p>
        )}
      </Panel>

      <Panel title="Flagged results" action={<button type="button" className={linkBtn} onClick={() => goTo("labs")}>All labs</button>}>
        {abnormal.length ? (
          <ul className="divide-y divide-line">
            {abnormal.map((r) => (
              <li key={r.panel.id + r.test} className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{r.test}</span>
                  <span className="block text-xs text-muted">
                    {longDate(r.panel.date)} · ref {r.range}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                  <span className="font-semibold">{r.value.toFixed(r.decimals)}</span>
                  <span className="text-xs text-muted">{r.unit}</span>
                  <FlagChip flag={r.flag} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-4 text-sm text-muted">Latest results are all within range.</p>
        )}
      </Panel>

      <Panel title="Recent visits" className="lg:col-span-3" action={<button type="button" className={linkBtn} onClick={() => goTo("visits")}>All visits</button>}>
        <ul className="divide-y divide-line">
          {visits.slice(0, 3).map((v) => (
            <li key={v.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
              <span className="w-28 shrink-0 tabular-nums text-muted">{longDate(v.date)}</span>
              <span className="min-w-0 flex-1 font-medium">{v.reason}</span>
              <span className="text-muted">
                {visitTypeLabel[v.type]} · {doctorById[v.doctorId].short}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function Vital({ label, value, unit, flag, prev }: { label: string; value: string; unit: string; flag?: boolean; prev?: number }) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 flex items-baseline gap-1">
        <span className={cn("font-display text-xl font-bold tabular-nums", flag && "text-critical")}>{value}</span>
        <span className="text-xs text-muted">{unit}</span>
      </dd>
      {prev !== undefined && prev !== 0 && (
        <dd className="mt-0.5 text-xs tabular-nums text-muted">
          {prev > 0 ? "+" : ""}
          {prev} since last visit
        </dd>
      )}
    </div>
  );
}

/* ---------- Visits ---------- */

function Visits({ record }: { record: PatientRecord }) {
  const { visits, upcoming } = record;
  return (
    <div className="flex flex-col gap-4">
      {upcoming.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {upcoming.map((a) => (
            <span key={a.id} className="inline-flex items-center gap-2 rounded-md border border-accent/40 bg-accent-soft px-3 py-1.5 text-sm text-accent">
              <span className="font-semibold">{statusLabel[a.status]}</span>
              {formatDate(a.date, { weekday: "short", day: "numeric", month: "short" })}, {formatTime(a.start)} · {visitTypeLabel[a.type]} with{" "}
              {doctorById[a.doctorId].short}
            </span>
          ))}
        </div>
      )}
      {visits.length === 0 ? (
        <Empty>No visits recorded yet.</Empty>
      ) : (
        <TableWrap>
          <caption className="sr-only">Past visits, most recent first</caption>
          <thead className="border-b border-line bg-sunk/60">
            <tr>
              <th scope="col" className={th}>Date</th>
              <th scope="col" className={th}>Type</th>
              <th scope="col" className={th}>Reason</th>
              <th scope="col" className={th}>Diagnosis</th>
              <th scope="col" className={th}>Doctor</th>
              <th scope="col" className={cn(th, "text-right")}>BP</th>
              <th scope="col" className={cn(th, "text-right")}>Weight</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visits.map((v) => (
              <tr key={v.id}>
                <td className={cn(td, "whitespace-nowrap tabular-nums")}>{longDate(v.date)}</td>
                <td className={td}>{visitTypeLabel[v.type]}</td>
                <td className={cn(td, "font-medium")}>{v.reason}</td>
                <td className={td}>
                  {v.diagnosis.label}
                  <span className="ml-1.5 font-mono text-xs text-muted">{v.diagnosis.code}</span>
                </td>
                <td className={cn(td, "whitespace-nowrap")}>{doctorById[v.doctorId].short}</td>
                <td className={cn(td, "text-right tabular-nums", (v.vitals.systolic >= 140 || v.vitals.diastolic >= 90) && "font-semibold text-critical")}>
                  {v.vitals.systolic}/{v.vitals.diastolic}
                </td>
                <td className={cn(td, "whitespace-nowrap text-right tabular-nums")}>{v.vitals.weightKg.toFixed(1)} kg</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </div>
  );
}

/* ---------- Notes (SOAP) ---------- */

function Notes({ record }: { record: PatientRecord }) {
  if (!record.notes.length) return <Empty>No clinical notes yet.</Empty>;
  return (
    <div className="flex flex-col gap-4">
      {record.notes.map((n) => (
        <article key={n.id} className="rounded-lg border border-line bg-surface">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold tracking-tight">{n.title}</h3>
              <p className="text-xs text-muted">
                {formatDate(n.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · {doctorById[n.doctorId].name}
              </p>
            </div>
            {n.signed ? (
              <Chip tone="good">Signed</Chip>
            ) : (
              <Chip tone="warn">
                <PenLine className="size-3" aria-hidden="true" />
                Draft, unsigned
              </Chip>
            )}
          </header>
          <dl className="grid grid-cols-1 divide-y divide-line text-sm">
            {(
              [
                ["S", "Subjective", n.subjective],
                ["O", "Objective", n.objective],
                ["A", "Assessment", n.assessment],
                ["P", "Plan", n.plan],
              ] as const
            ).map(([k, label, text]) => (
              <div key={k} className="grid grid-cols-[2rem_1fr] gap-x-3 px-4 py-2.5 sm:grid-cols-[8rem_1fr]">
                <dt className="font-mono text-xs font-medium uppercase tracking-wider text-muted">
                  <span className="sm:hidden">{k}</span>
                  <span className="hidden sm:inline">{label}</span>
                </dt>
                <dd className="max-w-[70ch] leading-relaxed">{text}</dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </div>
  );
}

/* ---------- Prescriptions ---------- */

function Prescriptions({ record }: { record: PatientRecord }) {
  const { prescriptions, patient } = record;
  if (!prescriptions.length) return <Empty>No prescriptions on file.</Empty>;
  return (
    <div className="flex flex-col gap-3">
      {patient.allergies.length > 0 && (
        <p className="flex items-center gap-1.5 text-sm text-critical">
          <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
          Check before prescribing: allergic to {patient.allergies.map((a) => a.substance).join(", ")}.
        </p>
      )}
      <TableWrap minWidth="52rem">
        <caption className="sr-only">Prescriptions, active first</caption>
        <thead className="border-b border-line bg-sunk/60">
          <tr>
            <th scope="col" className={th}>Medication</th>
            <th scope="col" className={th}>Directions</th>
            <th scope="col" className={cn(th, "text-right")}>Quantity</th>
            <th scope="col" className={cn(th, "text-right")}>Refills</th>
            <th scope="col" className={th}>Prescriber</th>
            <th scope="col" className={th}>Started</th>
            <th scope="col" className={th}>Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {prescriptions.map((rx) => (
            <tr key={rx.id} className={cn(rx.status !== "active" && "text-muted")}>
              <td className={td}>
                <span className={cn("font-medium", rx.status === "active" && "text-ink")}>{rx.drug}</span>
                <span className="block text-xs text-muted">{rx.strength}</span>
              </td>
              <td className={cn(td, "max-w-xs")}>{rx.sig}</td>
              <td className={cn(td, "whitespace-nowrap text-right tabular-nums")}>{rx.quantity}</td>
              <td className={cn(td, "text-right tabular-nums")}>{rx.refills}</td>
              <td className={cn(td, "whitespace-nowrap")}>{doctorById[rx.prescriberId].short}</td>
              <td className={cn(td, "whitespace-nowrap tabular-nums")}>{longDate(rx.started)}</td>
              <td className={td}>
                <Chip tone={rx.status === "active" ? "accent" : undefined}>{rx.status[0].toUpperCase() + rx.status.slice(1)}</Chip>
              </td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
    </div>
  );
}

/* ---------- Labs ---------- */

function latestPanels(labs: LabPanel[]) {
  const seen = new Set<string>();
  return labs.filter((l) => (seen.has(l.name) ? false : (seen.add(l.name), true)));
}

function FlagChip({ flag }: { flag: LabResult["flag"] }) {
  if (!flag) return null;
  return (
    <span className="rounded bg-critical/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-critical" title={flag === "H" ? "Above range" : "Below range"}>
      {flag}
    </span>
  );
}

function Labs({ labs }: { labs: LabPanel[] }) {
  if (!labs.length) return <Empty>No lab results on file.</Empty>;
  const byDate = labs.reduce<Record<string, LabPanel[]>>((acc, l) => ((acc[l.date] ??= []).push(l), acc), {});
  return (
    <div className="flex flex-col gap-6">
      {Object.entries(byDate).map(([date, panels]) => (
        <section key={date} className="flex flex-col gap-3">
          <h2 className="text-xs font-medium uppercase tracking-wider text-muted">
            Collected {formatDate(date, { weekday: "short", day: "numeric", month: "long", year: "numeric" })} · ordered by {doctorById[panels[0].orderedBy].short}
          </h2>
          <TableWrap minWidth="40rem">
            <thead className="border-b border-line bg-sunk/60">
              <tr>
                <th scope="col" className={th}>Test</th>
                <th scope="col" className={cn(th, "text-right")}>Result</th>
                <th scope="col" className={th}>Unit</th>
                <th scope="col" className={th}>Reference</th>
                <th scope="col" className={cn(th, "text-right")}>Previous</th>
              </tr>
            </thead>
            {panels.map((panel) => (
              <tbody key={panel.id} className="divide-y divide-line border-b border-line last:border-b-0">
                <tr>
                  <th scope="rowgroup" colSpan={5} className="bg-sunk/30 px-4 py-2 text-left text-sm font-semibold">
                    {panel.name}
                  </th>
                </tr>
                {panel.results.map((r) => (
                  <tr key={r.test}>
                    <th scope="row" className={cn(td, "font-normal")}>{r.test}</th>
                    <td className={cn(td, "text-right tabular-nums")}>
                      <span className="inline-flex items-center gap-1.5">
                        <span className={cn("font-semibold", r.flag && "text-critical")}>{r.value.toFixed(r.decimals)}</span>
                        <FlagChip flag={r.flag} />
                      </span>
                    </td>
                    <td className={cn(td, "text-muted")}>{r.unit}</td>
                    <td className={cn(td, "tabular-nums text-muted")}>{r.range}</td>
                    <td className={cn(td, "text-right tabular-nums text-muted")}>
                      {r.previous === undefined ? (
                        "—"
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          {r.previous.toFixed(r.decimals)}
                          <Trend now={r.value} before={r.previous} />
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </TableWrap>
        </section>
      ))}
    </div>
  );
}

function Trend({ now, before }: { now: number; before: number }) {
  const Icon = now > before ? ArrowUp : now < before ? ArrowDown : Minus;
  return <Icon className="size-3.5" aria-label={now > before ? "rising" : now < before ? "falling" : "unchanged"} />;
}

/* ---------- Bills ---------- */

function Bills({ bills, insurance }: { bills: Bill[]; insurance: string | null }) {
  if (!bills.length) return <Empty>No invoices yet.</Empty>;
  const sum = (f: (b: Bill) => number) => bills.reduce((s, b) => s + f(b), 0);
  const billed = sum((b) => b.amount);
  const ins = sum((b) => b.insurancePaid);
  const paid = sum((b) => b.patientPaid);
  const balance = billed - ins - paid;
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
        {[
          ["Billed", billed],
          [insurance ? `Paid by ${insurance}` : "Insurance (self-pay)", ins],
          ["Paid by patient", paid],
          ["Balance due", balance],
        ].map(([label, v]) => (
          <div key={label as string} className="min-w-0 bg-surface px-4 py-3">
            <dt className="truncate text-xs text-muted">{label}</dt>
            <dd className={cn("mt-1 font-display text-xl font-bold tabular-nums", label === "Balance due" && (v as number) > 0 && "text-critical")}>
              {formatMoney(v as number)}
            </dd>
          </div>
        ))}
      </dl>
      <TableWrap minWidth="50rem">
        <caption className="sr-only">Invoices, most recent first</caption>
        <thead className="border-b border-line bg-sunk/60">
          <tr>
            <th scope="col" className={th}>Invoice</th>
            <th scope="col" className={th}>Date</th>
            <th scope="col" className={th}>Description</th>
            <th scope="col" className={cn(th, "text-right")}>Amount</th>
            <th scope="col" className={cn(th, "text-right")}>Insurance</th>
            <th scope="col" className={cn(th, "text-right")}>Patient paid</th>
            <th scope="col" className={cn(th, "text-right")}>Balance</th>
            <th scope="col" className={th}>Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {bills.map((b) => {
            const bal = b.amount - b.insurancePaid - b.patientPaid;
            return (
              <tr key={b.id}>
                <td className={cn(td, "whitespace-nowrap font-mono text-xs")}>
                  <Link href={`/billing/${b.id}`} className="hover:text-accent hover:underline">
                    {b.number}
                  </Link>
                </td>
                <td className={cn(td, "whitespace-nowrap tabular-nums")}>{longDate(b.date)}</td>
                <td className={td}>{b.description}</td>
                <td className={cn(td, "text-right tabular-nums")}>{formatMoney(b.amount)}</td>
                <td className={cn(td, "text-right tabular-nums text-muted")}>{formatMoney(b.insurancePaid)}</td>
                <td className={cn(td, "text-right tabular-nums text-muted")}>{formatMoney(b.patientPaid)}</td>
                <td className={cn(td, "text-right font-semibold tabular-nums", bal === 0 && "font-normal text-muted")}>{formatMoney(bal)}</td>
                <td className={td}>
                  <StatusBadge status={b.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </TableWrap>
    </div>
  );
}
