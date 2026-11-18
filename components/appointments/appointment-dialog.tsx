"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { CircleAlert, CircleCheck, Search, X } from "lucide-react";
import {
  type Appointment,
  type AppointmentStatus,
  type VisitTypeId,
  NOW_MIN,
  TODAY,
  doctorById,
  doctors,
  findConflict,
  formatDate,
  formatTime,
  fullName,
  patientById,
  patients,
  slotProblem,
  statusLabel,
  visitTypes,
  visitTypeLabel,
} from "@/lib/clinic-data";
import { cn } from "@/lib/utils";

export type DialogState =
  | { mode: "new"; draft: Partial<Draft> }
  | { mode: "edit"; appointment: Appointment }
  | null;

type Draft = {
  patientId: string | null;
  doctorId: string;
  date: string;
  start: number;
  duration: number;
  type: VisitTypeId;
  reason: string;
};

type Props = {
  state: DialogState;
  appointments: Appointment[];
  onClose: () => void;
  onSave: (appointment: Appointment, mode: "new" | "edit") => void;
  onCancelAppointment: (id: string) => void;
  onStatusChange: (id: string, status: AppointmentStatus) => void;
};

export const fieldClass =
  "h-10 w-full rounded-md border border-line bg-bg px-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60";
const labelClass = "text-xs font-medium text-muted";

const timeOptions = Array.from({ length: 40 }, (_, i) => 8 * 60 + i * 15);

export function AppointmentDialog(props: Props) {
  const { state, onClose } = props;
  const key = state ? (state.mode === "edit" ? state.appointment.id : `new-${JSON.stringify(state.draft)}`) : "closed";

  return (
    <Dialog.Root open={state !== null} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[min(90dvh,760px)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border border-line bg-surface text-ink shadow-2xl shadow-black/20 focus:outline-none"
          aria-describedby={undefined}
        >
          {state && <DialogBody key={key} {...props} state={state} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DialogBody({ state, appointments, onSave, onCancelAppointment, onStatusChange }: Props & { state: NonNullable<DialogState> }) {
  const editing = state.mode === "edit" ? state.appointment : null;
  const locked = editing ? !["booked", "checked-in"].includes(editing.status) : false;

  const [draft, setDraft] = useState<Draft>(() =>
    editing
      ? { ...editing }
      : {
          patientId: null,
          doctorId: doctors[0].id,
          date: TODAY,
          start: Math.ceil((NOW_MIN + 15) / 15) * 15,
          duration: 30,
          type: "consultation",
          reason: "",
          ...(state.mode === "new" ? state.draft : {}),
        },
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [triedSubmit, setTriedSubmit] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const unchangedSlot =
    editing && editing.date === draft.date && editing.start === draft.start && editing.duration === draft.duration && editing.doctorId === draft.doctorId;
  const problem = locked ? null : unchangedSlot ? null : slotProblem(draft);
  const conflict = locked ? undefined : findConflict(appointments, draft, editing?.id);
  const conflictMsg = conflict
    ? `${doctorById[draft.doctorId].short} already has ${fullName(patientById[conflict.patientId])} ${formatTime(conflict.start)}–${formatTime(conflict.start + conflict.duration)}.`
    : null;
  const issue = !draft.patientId ? "Choose a patient." : (problem ?? conflictMsg);
  const doctor = doctorById[draft.doctorId];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSubmit(true);
    if (issue || !draft.patientId) return;
    onSave(
      {
        id: editing?.id ?? `a-new-${Date.now().toString(36)}`,
        status: editing?.status ?? "booked",
        ...draft,
        patientId: draft.patientId,
        reason: draft.reason.trim() || visitTypeLabel[draft.type],
      },
      editing ? "edit" : "new",
    );
  };

  const ids = useId();
  const f = (name: string) => `${ids}-${name}`;
  const patient = draft.patientId ? patientById[draft.patientId] : null;

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <Dialog.Title className="font-display text-lg font-bold tracking-tight">
            {editing ? (locked ? "Appointment details" : "Edit appointment") : "New appointment"}
          </Dialog.Title>
          {editing && (
            <p className="mt-0.5 text-sm text-muted">
              {formatDate(editing.date, { weekday: "long", day: "numeric", month: "long" })} · {formatTime(editing.start)}–
              {formatTime(editing.start + editing.duration)} · {statusLabel[editing.status]}
            </p>
          )}
        </div>
        <Dialog.Close className="-mr-1.5 rounded-md p-1.5 text-muted hover:bg-sunk hover:text-ink" aria-label="Close">
          <X className="size-5" />
        </Dialog.Close>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
        <div className="flex flex-col gap-1.5">
          <span className={labelClass} id={f("patient-label")}>
            Patient
          </span>
          {editing ? (
            <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-sunk px-3 py-2">
              <PatientSummary id={editing.patientId} />
              <Link href={`/patients/${editing.patientId}`} className="shrink-0 text-sm font-medium text-accent hover:underline">
                Open record
              </Link>
            </div>
          ) : (
            <PatientPicker
              inputId={f("patient")}
              labelledBy={f("patient-label")}
              value={draft.patientId}
              onChange={(id) => {
                set("patientId", id);
                // Default to the patient's own doctor when one hasn't been picked from the calendar.
                if (id && !(state.mode === "new" && state.draft.doctorId)) set("doctorId", patientById[id].primaryDoctorId);
              }}
              invalid={triedSubmit && !draft.patientId}
            />
          )}
          {patient && patient.allergies.length > 0 && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-critical">
              <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
              Allergies: {patient.allergies.map((a) => a.substance).join(", ")}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Visit type" id={f("type")}>
            <select
              id={f("type")}
              className={fieldClass}
              value={draft.type}
              disabled={locked}
              onChange={(e) => {
                const t = visitTypes.find((v) => v.id === e.target.value)!;
                setDraft((d) => ({ ...d, type: t.id, duration: t.minutes }));
              }}
            >
              {visitTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} ({t.minutes} min)
                </option>
              ))}
            </select>
          </Field>
          <Field label="Doctor" id={f("doctor")}>
            <select id={f("doctor")} className={fieldClass} value={draft.doctorId} disabled={locked} onChange={(e) => set("doctorId", e.target.value)}>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.specialty}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date" id={f("date")}>
            <input
              id={f("date")}
              type="date"
              className={fieldClass}
              value={draft.date}
              min={locked ? undefined : TODAY}
              disabled={locked}
              onChange={(e) => e.target.value && set("date", e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start" id={f("start")}>
              <select id={f("start")} className={cn(fieldClass, "tabular-nums")} value={draft.start} disabled={locked} onChange={(e) => set("start", Number(e.target.value))}>
                {!timeOptions.includes(draft.start) && <option value={draft.start}>{formatTime(draft.start)}</option>}
                {timeOptions.map((t) => (
                  <option key={t} value={t}>
                    {formatTime(t)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Length" id={f("duration")}>
              <select id={f("duration")} className={fieldClass} value={draft.duration} disabled={locked} onChange={(e) => set("duration", Number(e.target.value))}>
                {[15, 30, 45, 60, 90].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>

        <Field label="Reason for visit (optional)" id={f("reason")}>
          <textarea
            id={f("reason")}
            rows={2}
            className={cn(fieldClass, "h-auto resize-y py-2")}
            value={draft.reason}
            disabled={locked}
            placeholder="e.g. Persistent cough for 2 weeks"
            onChange={(e) => set("reason", e.target.value)}
          />
        </Field>

        {!locked && (
          <p
            role="status"
            className={cn(
              "flex items-start gap-2 rounded-md px-3 py-2 text-sm",
              issue && (triedSubmit || draft.patientId) ? "bg-critical/10 text-critical" : "bg-good/10 text-good",
              !draft.patientId && !triedSubmit && "invisible",
            )}
          >
            {issue ? <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
            <span>
              {issue ??
                `${doctor.short} is free ${formatDate(draft.date, { weekday: "short", day: "numeric", month: "short" })}, ${formatTime(draft.start)}–${formatTime(draft.start + draft.duration)} in ${doctor.room}.`}
            </span>
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
        {editing && !locked && (
          confirmCancel ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-critical">Cancel this appointment?</span>
              <button type="button" className="h-9 rounded-md bg-critical px-3 font-medium text-white hover:opacity-90" onClick={() => onCancelAppointment(editing.id)}>
                Yes, cancel it
              </button>
              <button type="button" className="h-9 rounded-md px-3 font-medium text-muted hover:bg-sunk" onClick={() => setConfirmCancel(false)}>
                Keep
              </button>
            </div>
          ) : (
            <>
              <button type="button" className="h-9 rounded-md px-3 text-sm font-medium text-critical hover:bg-critical/10" onClick={() => setConfirmCancel(true)}>
                Cancel appointment
              </button>
              {editing.status === "booked" && editing.date === TODAY && (
                <button
                  type="button"
                  className="h-9 rounded-md border border-line px-3 text-sm font-medium hover:bg-sunk"
                  onClick={() => onStatusChange(editing.id, "checked-in")}
                >
                  Check in
                </button>
              )}
            </>
          )
        )}
        {!confirmCancel && (
          <div className="ml-auto flex gap-2">
            <Dialog.Close className="h-9 rounded-md px-3 text-sm font-medium text-muted hover:bg-sunk hover:text-ink">{locked ? "Close" : "Discard"}</Dialog.Close>
            {!locked && (
              <button
                type="submit"
                className="h-9 rounded-md bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-90 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                aria-disabled={Boolean(issue)}
              >
                {editing ? "Save changes" : "Book appointment"}
              </button>
            )}
          </div>
        )}
      </div>
    </form>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
    </div>
  );
}

function PatientSummary({ id }: { id: string }) {
  const p = patientById[id];
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-medium">{fullName(p)}</span>
      <span className="font-mono text-xs text-muted">
        {p.mrn} · {p.dob.slice(0, 4)} · {p.sex}
      </span>
    </span>
  );
}

/** Type-ahead patient search (name, MRN or phone) following the ARIA combobox pattern. */
export function PatientPicker({
  inputId,
  labelledBy,
  value,
  onChange,
  invalid,
}: {
  inputId: string;
  labelledBy: string;
  value: string | null;
  onChange: (id: string | null) => void;
  invalid: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = `${inputId}-list`;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = patients.filter((p) => p.status === "active");
    if (!q) return list.slice(0, 6);
    const digits = q.replace(/\D/g, "");
    return list
      .filter(
        (p) =>
          `${p.firstName} ${p.lastName} ${p.mrn}`.toLowerCase().includes(q) ||
          (digits.length >= 3 && p.phone.replace(/\D/g, "").includes(digits)),
      )
      .slice(0, 6);
  }, [query]);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-sunk px-3 py-2">
        <PatientSummary id={value} />
        <button type="button" className="shrink-0 text-sm font-medium text-accent hover:underline" onClick={() => onChange(null)}>
          Change
        </button>
      </div>
    );
  }

  const choose = (id: string) => {
    onChange(id);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        id={inputId}
        role="combobox"
        aria-labelledby={labelledBy}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${listId}-${matches[active].id}` : undefined}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        placeholder="Search by name, MRN or phone"
        className={cn(fieldClass, "pl-9", invalid && "border-critical")}
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((i) => Math.min(i + 1, matches.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && open && matches[active]) {
            e.preventDefault();
            choose(matches[active].id);
          } else if (e.key === "Escape" && open) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-md border border-line bg-surface p-1 shadow-lg shadow-black/10">
          {matches.length === 0 && <li className="px-3 py-2 text-sm text-muted">No active patient matches “{query}”.</li>}
          {matches.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${p.id}`}
              role="option"
              aria-selected={i === active}
              className={cn("flex cursor-pointer items-center justify-between gap-3 rounded px-3 py-2 text-sm", i === active && "bg-sunk")}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p.id);
              }}
            >
              <span className="truncate font-medium">{fullName(p)}</span>
              <span className="shrink-0 font-mono text-xs text-muted">{p.mrn}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
