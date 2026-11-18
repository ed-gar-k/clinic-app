"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import {
  type Appointment,
  type AppointmentStatus,
  LUNCH,
  NOW_MIN,
  TODAY,
  addDays,
  clinicHours,
  doctorById,
  doctors,
  findConflict,
  formatDate,
  formatTime,
  fullName,
  initialAppointments,
  patientById,
  slotProblem,
  startOfWeek,
  statusLabel,
  visitTypeLabel,
  weekday,
} from "@/lib/clinic-data";
import { cn } from "@/lib/utils";
import { AppointmentDialog, type DialogState } from "./appointment-dialog";

/** Grid geometry: 08:00–18:00, 1.2px per minute, 15-minute snapping. */
const DAY_START = 8 * 60;
const DAY_END = 18 * 60;
const PX = 1.2;
const SNAP = 15;
const BODY_HEIGHT = (DAY_END - DAY_START) * PX;
const HOURS = Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => DAY_START + i * 60);

type View = "day" | "week";
type Slot = { date: string; doctorId: string; start: number };
type Lane = { date: string; doctorId: string; key: string; firstOfDay: boolean };

const movable = (a: Appointment) => a.status === "booked" || a.status === "checked-in";
const laneKey = (date: string, doctorId: string) => `${date}|${doctorId}`;

export function AppointmentsCalendar() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [appointments, setAppointments] = useState(initialAppointments);
  const [view, setView] = useState<View>("day");
  const [date, setDate] = useState(TODAY);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  // ?new=<patientId> (from a patient's record) opens the dialog with that patient chosen.
  const [dialog, setDialog] = useState<DialogState>(() => {
    const pid = searchParams.get("new");
    return pid && patientById[pid] ? { mode: "new", draft: { patientId: pid } } : null;
  });

  const scrollRef = useRef<HTMLDivElement>(null);

  // Open at the current time on first render.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = Math.max(0, (NOW_MIN - DAY_START - 60) * PX);
  }, []);

  const visibleDoctors = doctors.filter((d) => !hidden.has(d.id));
  const dates = useMemo(() => {
    if (view === "day") return [date];
    const mon = startOfWeek(date);
    return Array.from({ length: 6 }, (_, i) => addDays(mon, i)); // Mon–Sat; closed Sundays
  }, [view, date]);

  const lanes: Lane[] = dates.flatMap((d) =>
    visibleDoctors.map((doc, i) => ({ date: d, doctorId: doc.id, key: laneKey(d, doc.id), firstOfDay: i === 0 })),
  );

  const byLane = useMemo(() => {
    const m = new Map<string, Appointment[]>();
    for (const a of appointments) {
      const k = laneKey(a.date, a.doctorId);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(a);
    }
    return m;
  }, [appointments]);

  const inView = appointments.filter((a) => dates.includes(a.date) && !hidden.has(a.doctorId));
  const counts = inView.reduce(
    (acc, a) => ((acc[a.status] = (acc[a.status] ?? 0) + 1), acc),
    {} as Partial<Record<AppointmentStatus, number>>,
  );

  /* ---------- Navigation ---------- */

  const step = (dir: 1 | -1) => {
    if (view === "week") return setDate((d) => addDays(d, 7 * dir));
    setDate((d) => {
      let next = addDays(d, dir);
      if (weekday(next) === 0) next = addDays(next, dir);
      return next;
    });
  };

  const toggleDoctor = (id: string) =>
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(id)) next.delete(id);
      else if (doctors.length - next.size > 1) next.add(id);
      return next;
    });

  const title =
    view === "day"
      ? formatDate(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : `${formatDate(dates[0], { day: "numeric", month: "short" })} – ${formatDate(dates[5], { day: "numeric", month: "short", year: "numeric" })}`;

  /* ---------- Mutations ---------- */

  const describe = (s: Slot) =>
    `${formatDate(s.date, { weekday: "short", day: "numeric", month: "short" })}, ${formatTime(s.start)}`;

  const move = (id: string, target: Slot) => {
    const a = appointments.find((x) => x.id === id);
    if (!a) return;
    if (a.date === target.date && a.doctorId === target.doctorId && a.start === target.start) return;
    const slot = { ...target, duration: a.duration };
    const problem = slotProblem(slot);
    if (problem) return void toast.error(`Can't move there. ${problem}`);
    const clash = findConflict(appointments, slot, id);
    if (clash)
      return void toast.error(
        `${doctorById[target.doctorId].short} already has ${fullName(patientById[clash.patientId])} at ${formatTime(clash.start)}.`,
      );

    setAppointments((list) => list.map((x) => (x.id === id ? { ...x, ...target } : x)));
    const doctorNote = a.doctorId !== target.doctorId ? ` with ${doctorById[target.doctorId].short}` : "";
    toast.success(`Moved ${fullName(patientById[a.patientId])} to ${describe(target)}${doctorNote}`, {
      action: {
        label: "Undo",
        onClick: () =>
          setAppointments((list) =>
            list.map((x) => (x.id === id ? { ...x, date: a.date, doctorId: a.doctorId, start: a.start } : x)),
          ),
      },
    });
  };

  const closeDialog = () => {
    setDialog(null);
    if (searchParams.get("new")) router.replace(pathname, { scroll: false });
  };

  const save = (appt: Appointment, mode: "new" | "edit") => {
    setAppointments((list) => (mode === "new" ? [...list, appt] : list.map((x) => (x.id === appt.id ? appt : x))));
    const who = fullName(patientById[appt.patientId]);
    toast.success(
      mode === "new"
        ? `Booked ${who} for ${describe(appt)} with ${doctorById[appt.doctorId].short}`
        : `Updated ${who}'s appointment`,
    );
    if (!dates.includes(appt.date)) setDate(appt.date);
    setHidden((h) => {
      if (!h.has(appt.doctorId)) return h;
      const next = new Set(h);
      next.delete(appt.doctorId);
      return next;
    });
    closeDialog();
  };

  const cancelAppointment = (id: string) => {
    const a = appointments.find((x) => x.id === id)!;
    setAppointments((list) => list.filter((x) => x.id !== id));
    toast(`Cancelled ${fullName(patientById[a.patientId])}, ${describe(a)}`, {
      action: { label: "Undo", onClick: () => setAppointments((list) => [...list, a]) },
    });
    closeDialog();
  };

  const changeStatus = (id: string, status: AppointmentStatus) => {
    setAppointments((list) => list.map((x) => (x.id === id ? { ...x, status } : x)));
    toast.success(`${fullName(patientById[appointments.find((x) => x.id === id)!.patientId])} checked in`);
    closeDialog();
  };

  /* ---------- Drag to reschedule ---------- */

  type Drag = { id: string; pointerId: number; x: number; y: number; grab: number; moved: boolean; target: Slot | null };
  const dragRef = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [dragView, setDragView] = useState<{ id: string; target: Slot | null } | null>(null);

  const hitTest = (x: number, y: number, duration: number, grab: number): Slot | null => {
    const lane = document
      .elementsFromPoint(x, y)
      .find((el): el is HTMLElement => el instanceof HTMLElement && Boolean(el.dataset.lane));
    if (!lane) return null;
    const [laneDate, doctorId] = lane.dataset.lane!.split("|");
    const rect = lane.getBoundingClientRect();
    const raw = DAY_START + (y - rect.top) / PX - grab;
    const start = Math.min(Math.max(Math.round(raw / SNAP) * SNAP, DAY_START), DAY_END - duration);
    return { date: laneDate, doctorId, start };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>, a: Appointment) => {
    if (e.button !== 0 || !movable(a)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = { id: a.id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, grab: (e.clientY - rect.top) / PX, moved: false, target: null };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>, a: Appointment) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.moved = true;

    // Scroll the grid when dragging near its edges.
    const box = scrollRef.current?.getBoundingClientRect();
    if (box && scrollRef.current) {
      const dy = e.clientY < box.top + 70 ? -14 : e.clientY > box.bottom - 40 ? 14 : 0;
      const dx = e.clientX < box.left + 80 ? -14 : e.clientX > box.right - 40 ? 14 : 0;
      if (dx || dy) scrollRef.current.scrollBy(dx, dy);
    }

    d.target = hitTest(e.clientX, e.clientY, a.duration, d.grab);
    setDragView({ id: d.id, target: d.target });
  };

  const endDrag = (commit: boolean) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (d.moved) {
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      if (commit && d.target) move(d.id, d.target);
    }
    setDragView(null);
  };

  useEffect(() => {
    if (!dragView) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && endDrag(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const dragged = dragView ? appointments.find((a) => a.id === dragView.id) : undefined;
  const dragIssue =
    dragged && dragView?.target
      ? slotProblem({ ...dragView.target, duration: dragged.duration }) ??
        (findConflict(appointments, { ...dragView.target, duration: dragged.duration }, dragged.id) ? "Overlaps another appointment" : null)
      : null;

  /* ---------- Click an empty slot to book ---------- */

  const onLaneClick = (e: React.MouseEvent<HTMLDivElement>, lane: Lane) => {
    if (e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const start = DAY_START + Math.floor((e.clientY - rect.top) / PX / SNAP) * SNAP;
    if (slotProblem({ date: lane.date, start, duration: SNAP })) return;
    setDialog({ mode: "new", draft: { date: lane.date, doctorId: lane.doctorId, start } });
  };

  /* ---------- Render ---------- */

  const closedDay = view === "day" && clinicHours(date) === null;
  const laneMin = view === "day" ? 168 : visibleDoctors.length > 2 ? 46 : 84;
  const template = `3.5rem repeat(${lanes.length}, minmax(${laneMin}px, 1fr))`;
  const headerRows = view === "week" ? "h-9" : "h-14";

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setDate(TODAY)} className="h-9 rounded-md border border-line bg-surface px-3 text-sm font-medium hover:bg-sunk">
            Today
          </button>
          <button type="button" onClick={() => step(-1)} className="grid size-9 place-items-center rounded-md text-muted hover:bg-sunk hover:text-ink" aria-label={view === "day" ? "Previous day" : "Previous week"}>
            <ChevronLeft className="size-5" />
          </button>
          <button type="button" onClick={() => step(1)} className="grid size-9 place-items-center rounded-md text-muted hover:bg-sunk hover:text-ink" aria-label={view === "day" ? "Next day" : "Next week"}>
            <ChevronRight className="size-5" />
          </button>
        </div>
        <h2 className="font-display text-lg font-bold tracking-tight tabular-nums" aria-live="polite">
          {title}
        </h2>

        <div className="ml-auto flex items-center gap-3">
          <div role="radiogroup" aria-label="Calendar view" className="flex rounded-md border border-line bg-sunk p-0.5">
            {(["day", "week"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={view === v}
                onClick={() => setView(v)}
                className={cn(
                  "h-8 rounded px-3 text-sm font-medium capitalize",
                  view === v ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {v}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setDialog({ mode: "new", draft: date >= TODAY && view === "day" ? { date } : {} })}
            className="flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-sm font-semibold text-accent-ink hover:opacity-90"
          >
            <Plus className="size-4" aria-hidden="true" />
            New appointment
          </button>
        </div>
      </div>

      {/* Doctor filter and summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show doctors">
          {doctors.map((d) => {
            const on = !hidden.has(d.id);
            return (
              <button
                key={d.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleDoctor(d.id)}
                style={{ "--doc": `var(--doc-${d.color})` } as React.CSSProperties}
                className={cn(
                  "flex h-8 items-center gap-2 rounded-full border px-3 text-sm transition-colors",
                  on ? "border-[var(--doc)] bg-[color-mix(in_oklab,var(--doc)_10%,var(--surface))] font-medium" : "border-line text-muted hover:text-ink",
                )}
              >
                <span className={cn("size-2.5 rounded-full", on ? "bg-[var(--doc)]" : "border border-current")} aria-hidden="true" />
                {d.short}
              </button>
            );
          })}
        </div>
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums text-muted">
          <Stat label="appointments" value={inView.filter((a) => a.status !== "no-show").length} strong />
          {(counts["checked-in"] ?? 0) > 0 && <Stat label="waiting" value={counts["checked-in"]!} tone="warn" />}
          {(counts["in-room"] ?? 0) > 0 && <Stat label="in room" value={counts["in-room"]!} />}
          {(counts.done ?? 0) > 0 && <Stat label="completed" value={counts.done!} />}
          {(counts["no-show"] ?? 0) > 0 && <Stat label="no-show" value={counts["no-show"]!} />}
        </dl>
      </div>

      {/* Calendar grid */}
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        {closedDay ? (
          <div className="grid place-items-center px-6 py-24 text-center">
            <p className="font-medium">The clinic is closed on Sundays.</p>
            <button type="button" onClick={() => step(1)} className="mt-2 text-sm font-medium text-accent hover:underline">
              Go to Monday
            </button>
          </div>
        ) : (
          <div ref={scrollRef} className="h-[calc(100dvh-17rem)] min-h-[26rem] overflow-auto overscroll-contain">
            <div className="grid" style={{ gridTemplateColumns: template }}>
              {/* Header */}
              <div
                className={cn("sticky left-0 top-0 z-30 border-b border-r border-line bg-surface", view === "week" && "row-span-2")}
                aria-hidden="true"
              />
              {view === "week"
                ? dates.map((d) => (
                    <div
                      key={d}
                      style={{ gridColumn: `span ${visibleDoctors.length}` }}
                      className={cn(
                        "sticky top-0 z-20 flex items-center justify-center gap-1.5 border-b border-l-2 border-line bg-surface text-sm",
                        headerRows,
                      )}
                    >
                      <span className="text-muted">{formatDate(d, { weekday: "short" })}</span>
                      <span
                        className={cn(
                          "grid min-w-7 place-items-center rounded-full px-1.5 py-0.5 font-display font-bold tabular-nums",
                          d === TODAY && "bg-accent text-accent-ink",
                        )}
                      >
                        {formatDate(d, { day: "numeric" })}
                      </span>
                    </div>
                  ))
                : null}
              {lanes.map((lane) => {
                const doc = doctorById[lane.doctorId];
                const n = (byLane.get(lane.key) ?? []).filter((a) => a.status !== "no-show").length;
                return view === "week" ? (
                  <div
                    key={`h-${lane.key}`}
                    title={doc.name}
                    style={{ "--doc": `var(--doc-${doc.color})` } as React.CSSProperties}
                    className={cn(
                      "sticky top-9 z-20 flex h-7 items-center justify-center gap-1 border-b border-line bg-surface font-mono text-[11px] text-muted",
                      lane.firstOfDay ? "border-l-2" : "border-l",
                    )}
                  >
                    <span className="size-1.5 rounded-full bg-[var(--doc)]" aria-hidden="true" />
                    {visibleDoctors.length > 2 ? doc.initials : doc.short}
                  </div>
                ) : (
                  <div
                    key={`h-${lane.key}`}
                    style={{ "--doc": `var(--doc-${doc.color})` } as React.CSSProperties}
                    className="sticky top-0 z-20 flex h-14 min-w-0 flex-col justify-center border-b border-l border-line bg-surface px-3"
                  >
                    <span className="flex items-center gap-2 truncate text-sm font-semibold">
                      <span className="size-2.5 shrink-0 rounded-full bg-[var(--doc)]" aria-hidden="true" />
                      {doc.name}
                    </span>
                    <span className="truncate text-xs text-muted">
                      {doc.room} · {n} {n === 1 ? "patient" : "patients"}
                    </span>
                  </div>
                );
              })}

              {/* Time gutter */}
              <div className="sticky left-0 z-10 border-r border-line bg-surface" style={{ height: BODY_HEIGHT, position: "sticky" }} aria-hidden="true">
                {HOURS.map((h) => (
                  <span
                    key={h}
                    className="absolute right-2 -translate-y-1/2 font-mono text-[11px] tabular-nums text-muted first:translate-y-0.5 last:-translate-y-full"
                    style={{ top: (h - DAY_START) * PX }}
                  >
                    {formatTime(h)}
                  </span>
                ))}
                {dates.includes(TODAY) && NOW_MIN > DAY_START && NOW_MIN < DAY_END && (
                  <span
                    className="absolute right-1 z-10 -translate-y-1/2 rounded bg-critical px-1 font-mono text-[10px] font-medium tabular-nums text-white"
                    style={{ top: (NOW_MIN - DAY_START) * PX }}
                  >
                    {formatTime(NOW_MIN)}
                  </span>
                )}
              </div>

              {/* Lanes */}
              {lanes.map((lane) => {
                const doc = doctorById[lane.doctorId];
                const hours = clinicHours(lane.date);
                const closed: [number, number, string][] = [];
                if (hours) {
                  if (hours[0] > DAY_START) closed.push([DAY_START, hours[0], "Closed"]);
                  if (hours[1] < DAY_END) closed.push([hours[1], DAY_END, "Closed"]);
                  if (weekday(lane.date) !== 6) closed.push([LUNCH[0], LUNCH[1], "Lunch"]);
                }
                const target = dragView?.target && dragView.target.date === lane.date && dragView.target.doctorId === lane.doctorId ? dragView.target : null;
                return (
                  <div
                    key={lane.key}
                    data-lane={lane.key}
                    onClick={(e) => onLaneClick(e, lane)}
                    aria-label={`${doc.name}, ${formatDate(lane.date, { weekday: "long", day: "numeric", month: "long" })}`}
                    role="group"
                    className={cn("relative border-line", lane.firstOfDay && view === "week" ? "border-l-2" : "border-l")}
                    style={{
                      height: BODY_HEIGHT,
                      backgroundImage: `linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(color-mix(in oklab, var(--line) 45%, transparent) 1px, transparent 1px)`,
                      backgroundSize: `100% ${60 * PX}px, 100% ${60 * PX}px`,
                      backgroundPosition: `0 0, 0 ${30 * PX}px`,
                    }}
                  >
                    {closed.map(([from, to, label]) => (
                      <div
                        key={from}
                        className="pointer-events-none absolute inset-x-0 flex items-center justify-center"
                        style={{
                          top: (from - DAY_START) * PX,
                          height: (to - from) * PX,
                          backgroundImage: "repeating-linear-gradient(135deg, var(--sunk) 0 5px, transparent 5px 10px)",
                        }}
                      >
                        {view === "day" && <span className="rounded bg-surface px-1.5 text-[11px] font-medium text-muted">{label}</span>}
                      </div>
                    ))}
                    {lane.date === TODAY && (
                      <div className="pointer-events-none absolute inset-x-0 z-[5] h-0.5 bg-critical" style={{ top: (NOW_MIN - DAY_START) * PX - 1 }} aria-hidden="true" />
                    )}
                    {(byLane.get(lane.key) ?? []).map((a) => (
                      <AppointmentCard
                        key={a.id}
                        a={a}
                        compact={view === "week"}
                        narrow={view === "week" && visibleDoctors.length > 2}
                        dragging={dragView?.id === a.id && Boolean(dragView.target)}
                        onPointerDown={(e) => onPointerDown(e, a)}
                        onPointerMove={(e) => onPointerMove(e, a)}
                        onPointerUp={() => endDrag(true)}
                        onPointerCancel={() => endDrag(false)}
                        onClick={() => {
                          if (suppressClick.current) return;
                          setDialog({ mode: "edit", appointment: a });
                        }}
                      />
                    ))}
                    {target && dragged && (
                      <div
                        className={cn(
                          "pointer-events-none absolute inset-x-[3px] z-20 rounded-[5px] border-2 border-dashed px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                          dragIssue ? "border-critical bg-critical/10 text-critical" : "border-accent bg-accent-soft text-accent",
                        )}
                        style={{ top: (target.start - DAY_START) * PX, height: dragged.duration * PX - 2 }}
                      >
                        {formatTime(target.start)}
                        {view === "day" && dragIssue && <span className="block font-normal">{dragIssue}</span>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <Legend />

      <AppointmentDialog
        state={dialog}
        appointments={appointments}
        onClose={closeDialog}
        onSave={save}
        onCancelAppointment={cancelAppointment}
        onStatusChange={changeStatus}
      />
    </div>
  );
}

function Stat({ label, value, strong, tone }: { label: string; value: number; strong?: boolean; tone?: "warn" }) {
  return (
    <div className="flex items-baseline gap-1">
      <dt className="sr-only">{label}</dt>
      <dd className={cn(strong && "font-semibold text-ink", tone === "warn" && "font-semibold text-warn")}>{value}</dd>
      <span aria-hidden="true">{label}</span>
    </div>
  );
}

type CardProps = {
  a: Appointment;
  compact: boolean;
  narrow: boolean;
  dragging: boolean;
  onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onClick: () => void;
};

function AppointmentCard({ a, compact, narrow, dragging, ...handlers }: CardProps) {
  const p = patientById[a.patientId];
  const doc = doctorById[a.doctorId];
  const end = a.start + a.duration;
  const canMove = movable(a);
  const tall = a.duration >= 30;
  const name = narrow ? p.lastName : fullName(p);

  return (
    <button
      type="button"
      {...handlers}
      title={`${formatTime(a.start)}–${formatTime(end)} · ${fullName(p)} · ${visitTypeLabel[a.type]} · ${a.reason} · ${statusLabel[a.status]}`}
      aria-label={`${formatTime(a.start)} to ${formatTime(end)}, ${fullName(p)}, ${visitTypeLabel[a.type]}, ${statusLabel[a.status]}.${canMove ? " Drag to reschedule, or press Enter to edit." : ""}`}
      style={{ top: (a.start - DAY_START) * PX + 1, height: a.duration * PX - 2, "--doc": `var(--doc-${doc.color})` } as React.CSSProperties}
      className={cn(
        "group absolute inset-x-[3px] z-10 flex flex-col overflow-hidden rounded-[5px] border-l-[3px] border-[var(--doc)] px-1.5 text-left leading-tight text-ink transition-[opacity,box-shadow]",
        "bg-[color-mix(in_oklab,var(--doc)_13%,var(--surface))] hover:bg-[color-mix(in_oklab,var(--doc)_22%,var(--surface))]",
        tall ? "py-1" : "justify-center",
        canMove ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-pointer",
        a.status === "done" && "opacity-55",
        a.status === "no-show" && "border border-l-[3px] border-dashed bg-surface text-muted hover:bg-sunk",
        a.status === "in-room" && "ring-2 ring-inset ring-[var(--doc)]",
        dragging && "opacity-30",
      )}
    >
      <span className={cn("flex min-w-0 items-center gap-1 text-xs font-semibold", a.status === "no-show" && "line-through")}>
        {a.status === "checked-in" && <span className="size-1.5 shrink-0 rounded-full bg-warn" aria-hidden="true" />}
        {a.status === "done" && <Check className="size-3 shrink-0" aria-hidden="true" />}
        <span className="truncate">{name}</span>
        {!tall && !compact && <span className="shrink-0 font-normal tabular-nums text-muted">{formatTime(a.start)}</span>}
      </span>
      {tall && (
        <span className="truncate text-[11px] tabular-nums text-muted">
          {formatTime(a.start)}
          {!narrow && <> · {compact ? visitTypeLabel[a.type] : a.reason}</>}
        </span>
      )}
      {tall && !compact && a.duration >= 45 && a.type !== "procedure" && (
        <span className="mt-auto truncate text-[11px] text-muted">{visitTypeLabel[a.type]}</span>
      )}
    </button>
  );
}

function Legend() {
  const items: { label: string; swatch: React.ReactNode }[] = [
    { label: "Booked", swatch: <span className="h-3 w-4 rounded-sm border-l-[3px] border-doc-1 bg-[color-mix(in_oklab,var(--doc-1)_13%,var(--surface))]" /> },
    { label: "Waiting (checked in)", swatch: <span className="size-2 rounded-full bg-warn" /> },
    { label: "In room", swatch: <span className="h-3 w-4 rounded-sm ring-2 ring-inset ring-doc-1" /> },
    { label: "Completed", swatch: <Check className="size-3.5 text-muted" /> },
    { label: "No-show", swatch: <span className="h-3 w-4 rounded-sm border border-dashed border-muted" /> },
    { label: "Closed or lunch", swatch: <span className="h-3 w-4 rounded-sm" style={{ backgroundImage: "repeating-linear-gradient(135deg, var(--line) 0 3px, transparent 3px 6px)" }} /> },
  ];
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-muted">
      <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Legend">
        {items.map((i) => (
          <li key={i.label} className="flex items-center gap-1.5">
            <span className="grid w-4 place-items-center" aria-hidden="true">
              {i.swatch}
            </span>
            {i.label}
          </li>
        ))}
      </ul>
      <p>Click an empty slot to book. Drag a booked appointment to move it; Esc cancels the drag.</p>
    </div>
  );
}
