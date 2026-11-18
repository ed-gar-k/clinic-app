"use client";

import { useId, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeft, Ban, CircleAlert, FileText, LoaderCircle, Plus, Send, Trash2, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { PatientSearch } from "@/components/billing/patient-search";
import { StatusBadge } from "@/components/billing/status-badge";
import { btn, btnPrimary, btnSecondary, card, fieldClass, labelClass } from "@/components/billing/styles";
import { recordPayment, saveInvoice, voidInvoice } from "@/lib/actions/billing";
import {
  PAYMENT_TERMS_DAYS,
  addDays,
  catalog,
  formatCents,
  formatDate,
  invoiceStatus,
  invoiceTotals,
  lineTotal,
  newKey,
  parseCents,
  paymentMethodLabel,
  type Invoice,
  type LineItem,
  type PatientRef,
  type PaymentMethod,
  type Provider,
} from "@/lib/billing";
import { cn } from "@/lib/utils";

const longDate = (d: string) => formatDate(d, { day: "numeric", month: "short", year: "numeric" });

type EditorProps = {
  initial: Invoice;
  patient: PatientRef | null;
  providers: Provider[];
  today: string;
};

/**
 * Builder for a new invoice (`initial.id === null`) or an existing one. Drafts are editable;
 * issued invoices take payments. Remounts whenever the server sends a newer copy, so local
 * state never goes stale after a save.
 */
export function InvoiceEditor(props: EditorProps) {
  return <Editor key={JSON.stringify(props.initial)} {...props} />;
}

function Editor({ initial, patient: initialPatient, providers, today }: EditorProps) {
  const router = useRouter();
  const f = useId();
  const [inv, setInv] = useState(initial);
  const [patient, setPatient] = useState(initialPatient);
  const [tried, setTried] = useState(false);
  const [paying, setPaying] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [pending, startTransition] = useTransition();

  const isNew = inv.id === null;
  const editable = inv.state === "draft";
  const totals = invoiceTotals(inv);
  const status = invoiceStatus(inv, totals, today);
  const dirty = JSON.stringify(inv) !== JSON.stringify(initial);
  const title = inv.number ?? "New invoice";
  // A provider who has since left the clinic still shows on old invoices.
  const providerOptions =
    inv.providerId && !providers.some((p) => p.id === inv.providerId)
      ? [...providers, { id: inv.providerId, name: "Former staff member", role: "" }]
      : providers;

  const set = <K extends keyof Invoice>(k: K, v: Invoice[K]) => setInv((i) => ({ ...i, [k]: v }));
  const setLine = (key: string, patch: Partial<LineItem>) =>
    setInv((i) => ({ ...i, lines: i.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));
  const addLine = (item?: (typeof catalog)[number]) =>
    setInv((i) => ({
      ...i,
      lines: [
        ...i.lines,
        item
          ? { key: newKey("li"), code: item.code, description: item.description, quantity: 1, unitCents: item.unitCents, taxable: item.taxable }
          : { key: newKey("li"), code: "", description: "", quantity: 1, unitCents: 0, taxable: false },
      ],
    }));

  const problems = useMemo(() => {
    const out: string[] = [];
    if (!inv.patientId) out.push("Choose a patient.");
    if (!inv.lines.length) out.push("Add at least one line item.");
    if (inv.lines.some((l) => !l.description.trim())) out.push("Every line needs a description.");
    if (inv.lines.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1)) out.push("Quantities must be whole numbers of 1 or more.");
    if (inv.lines.length && totals.total <= 0) out.push("The invoice total must be more than zero.");
    if (inv.dueDate < inv.issueDate) out.push("The due date can't be before the issue date.");
    if (!(inv.taxRate >= 0 && inv.taxRate <= 30)) out.push("Tax rate must be between 0% and 30%.");
    return out;
  }, [inv, totals.total]);

  const save = (issue: boolean) =>
    startTransition(async () => {
      const res = await saveInvoice(inv, issue);
      if (!res.ok) return void toast.error(res.error);
      toast.success(issue ? `${res.number} issued to ${patient?.name ?? "the patient"}` : `Draft ${res.number} saved`);
      if (isNew) router.replace(`/billing/${res.id}`);
    });

  const saveDraft = () => {
    if (!inv.patientId) {
      setTried(true);
      return void toast.error("Choose a patient before saving the draft.");
    }
    save(false);
  };

  const issue = () => {
    setTried(true);
    if (problems.length) return void toast.error("Fix the highlighted fields to issue this invoice.");
    save(true);
  };

  const invalidLine = (l: LineItem) => tried && (!l.description.trim() || !Number.isInteger(l.quantity) || l.quantity < 1);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link href="/billing" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden="true" /> Billing
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
            <StatusBadge status={status} className="text-sm" />
          </div>
          <p className="mt-1 text-sm text-muted">
            {isNew
              ? "The invoice number is assigned when you first save."
              : inv.state === "draft"
                ? "Draft. Not visible to the patient until issued."
                : inv.state === "void"
                  ? "Voided. Kept for the audit trail."
                  : `Issued ${longDate(inv.issueDate)} · due ${longDate(inv.dueDate)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && (
            <>
              <button type="button" className={btnSecondary} onClick={saveDraft} disabled={pending || (!isNew && !dirty)}>
                Save draft
              </button>
              <button type="button" className={btnPrimary} onClick={issue} disabled={pending}>
                {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
                Issue invoice
              </button>
            </>
          )}
          {inv.state === "issued" && (
            <>
              {totals.paid === 0 && (
                <button type="button" className={cn(btnSecondary, "text-critical")} onClick={() => setVoiding(true)} disabled={pending}>
                  <Ban className="size-4" aria-hidden="true" /> Void
                </button>
              )}
              {totals.balance > 0 && (
                <button type="button" className={btnPrimary} onClick={() => setPaying(true)} disabled={pending}>
                  <Wallet className="size-4" aria-hidden="true" /> Record payment
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Details */}
          <section className={cn(card, "p-5")} aria-labelledby={`${f}-details`}>
            <h2 id={`${f}-details`} className="font-display text-base font-bold">
              Details
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <span className={labelClass} id={`${f}-patient-label`}>
                  Patient
                </span>
                {editable ? (
                  <PatientSearch
                    inputId={`${f}-patient`}
                    labelledBy={`${f}-patient-label`}
                    value={patient}
                    onChange={(p) => {
                      setPatient(p);
                      setInv((i) => ({ ...i, patientId: p?.id ?? "", providerId: p?.primaryProviderId ?? i.providerId }));
                    }}
                    invalid={tried && !inv.patientId}
                  />
                ) : (
                  patient && (
                    <div className="flex min-w-0 flex-col rounded-md border border-line bg-sunk px-3 py-2">
                      <span className="truncate text-sm font-medium">{patient.name}</span>
                      <span className="font-mono text-xs text-muted">{patient.mrn}</span>
                    </div>
                  )
                )}
                {patient && <p className="text-xs text-muted">{patient.insurance ? `Insurance: ${patient.insurance}` : "Self-pay, no insurance on file"}</p>}
              </div>
              <Field label="Doctor" id={`${f}-doctor`}>
                <select
                  id={`${f}-doctor`}
                  className={fieldClass}
                  value={inv.providerId ?? ""}
                  disabled={!editable}
                  onChange={(e) => set("providerId", e.target.value || null)}
                >
                  <option value="">Not assigned</option>
                  {providerOptions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                      {d.role && ` · ${d.role}`}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Issue date" id={`${f}-issued`}>
                  <input
                    id={`${f}-issued`}
                    type="date"
                    className={fieldClass}
                    value={inv.issueDate}
                    max={today}
                    disabled={!editable}
                    onChange={(e) => e.target.value && setInv((i) => ({ ...i, issueDate: e.target.value, dueDate: addDays(e.target.value, PAYMENT_TERMS_DAYS) }))}
                  />
                </Field>
                <Field label="Due date" id={`${f}-due`}>
                  <input
                    id={`${f}-due`}
                    type="date"
                    className={cn(fieldClass, tried && inv.dueDate < inv.issueDate && "border-critical")}
                    value={inv.dueDate}
                    min={inv.issueDate}
                    disabled={!editable}
                    aria-invalid={(tried && inv.dueDate < inv.issueDate) || undefined}
                    onChange={(e) => e.target.value && set("dueDate", e.target.value)}
                  />
                </Field>
              </div>
            </div>
          </section>

          {/* Line items */}
          <section className={card} aria-labelledby={`${f}-lines`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2 id={`${f}-lines`} className="font-display text-base font-bold">
                Line items
              </h2>
              {editable && (
                <div className="flex flex-wrap gap-2">
                  <label htmlFor={`${f}-catalog`} className="sr-only">
                    Add from fee schedule
                  </label>
                  <select
                    id={`${f}-catalog`}
                    value=""
                    onChange={(e) => {
                      const item = catalog.find((c) => c.code === e.target.value);
                      if (item) addLine(item);
                    }}
                    className="h-9 max-w-[14rem] rounded-md border border-line bg-surface px-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  >
                    <option value="" disabled>
                      Add from fee schedule…
                    </option>
                    {(["Visits", "Services", "Supplies"] as const).map((g) => (
                      <optgroup key={g} label={g}>
                        {catalog
                          .filter((c) => c.group === g)
                          .map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.description} · {formatCents(c.unitCents)}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                  <button type="button" className={btnSecondary} onClick={() => addLine()}>
                    <Plus className="size-4" aria-hidden="true" /> Custom line
                  </button>
                </div>
              )}
            </div>

            {inv.lines.length === 0 ? (
              <div className={cn("flex flex-col items-center gap-2 px-5 py-12 text-center", tried && "text-critical")}>
                <FileText className="size-8 opacity-50" aria-hidden="true" />
                <p className="text-sm font-medium">No line items yet.</p>
                <p className="max-w-xs text-sm text-muted">Pick a visit, service or supply from the fee schedule, or add a custom line.</p>
              </div>
            ) : (
              <div className="px-5 py-3">
                <div
                  className="hidden gap-3 pb-2 text-xs font-medium text-muted sm:grid sm:grid-cols-[minmax(0,1fr)_4.5rem_7rem_3.5rem_6.5rem_2.25rem]"
                  aria-hidden="true"
                >
                  <span>Description</span>
                  <span>Qty</span>
                  <span>Unit price</span>
                  <span className="text-center">Tax</span>
                  <span className="text-right">Amount</span>
                  <span />
                </div>
                <ul className="divide-y divide-line">
                  {inv.lines.map((l, i) => (
                    <li key={l.key} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_4.5rem_7rem_3.5rem_6.5rem_2.25rem] sm:items-center sm:gap-3">
                      <div className="min-w-0">
                        {editable ? (
                          <input
                            aria-label={`Description, line ${i + 1}`}
                            className={cn(fieldClass, invalidLine(l) && !l.description.trim() && "border-critical")}
                            aria-invalid={(tried && !l.description.trim()) || undefined}
                            placeholder="What was provided"
                            value={l.description}
                            onChange={(e) => setLine(l.key, { description: e.target.value })}
                          />
                        ) : (
                          <p className="text-sm font-medium">{l.description}</p>
                        )}
                        {l.code && <p className="mt-0.5 font-mono text-[11px] text-muted">{l.code}</p>}
                      </div>
                      <div className="flex items-center gap-2 sm:contents">
                        {editable ? (
                          <input
                            aria-label={`Quantity, line ${i + 1}`}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            step={1}
                            className={cn(fieldClass, "w-20 tabular-nums sm:w-full", tried && (l.quantity < 1 || !Number.isInteger(l.quantity)) && "border-critical")}
                            value={Number.isNaN(l.quantity) ? "" : l.quantity}
                            onChange={(e) => setLine(l.key, { quantity: e.target.valueAsNumber })}
                          />
                        ) : (
                          <span className="text-sm tabular-nums text-muted">× {l.quantity}</span>
                        )}
                        {editable ? (
                          <PriceInput label={`Unit price, line ${i + 1}`} cents={l.unitCents} onChange={(c) => setLine(l.key, { unitCents: c })} />
                        ) : (
                          <span className="text-sm tabular-nums text-muted">{formatCents(l.unitCents)}</span>
                        )}
                        <label className="flex items-center justify-center gap-1.5 text-xs text-muted">
                          <input
                            type="checkbox"
                            aria-label={`Taxable, line ${i + 1}`}
                            className="size-4 accent-[var(--accent)]"
                            checked={l.taxable}
                            disabled={!editable}
                            onChange={(e) => setLine(l.key, { taxable: e.target.checked })}
                          />
                          <span className="sm:hidden" aria-hidden="true">Tax</span>
                        </label>
                        <span className="ml-auto text-right text-sm font-medium tabular-nums sm:ml-0">{formatCents(lineTotal(l))}</span>
                        {editable ? (
                          <button
                            type="button"
                            aria-label={`Remove line ${i + 1}`}
                            className="grid size-9 place-items-center rounded-md text-muted hover:bg-sunk hover:text-critical"
                            onClick={() => setInv((x) => ({ ...x, lines: x.lines.filter((y) => y.key !== l.key) }))}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        ) : (
                          <span className="hidden sm:block" />
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Payments */}
          {inv.state !== "draft" && (
            <section className={card} aria-labelledby={`${f}-payments`}>
              <h2 id={`${f}-payments`} className="border-b border-line px-5 py-4 font-display text-base font-bold">
                Payments
              </h2>
              {inv.payments.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-muted">No payments recorded yet.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {inv.payments.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                      <span className="flex flex-col">
                        <span className="font-medium">
                          {paymentMethodLabel[p.method]}
                          {p.reference && <span className="font-normal text-muted"> · {p.reference}</span>}
                        </span>
                        <span className="text-xs tabular-nums text-muted">{longDate(p.date)}</span>
                      </span>
                      <span className="font-medium tabular-nums text-good">−{formatCents(p.amountCents)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className={cn(card, "p-5")}>
            <Field label="Notes for the patient" id={`${f}-notes`}>
              {editable ? (
                <textarea
                  id={`${f}-notes`}
                  rows={3}
                  maxLength={2000}
                  className={cn(fieldClass, "h-auto py-2")}
                  placeholder="Optional. Shown on the printed invoice."
                  value={inv.notes}
                  onChange={(e) => set("notes", e.target.value)}
                />
              ) : (
                <p id={`${f}-notes`} className="text-sm">
                  {inv.notes || <span className="text-muted">None</span>}
                </p>
              )}
            </Field>
          </section>
        </div>

        {/* Summary */}
        <aside className={cn(card, "flex flex-col gap-4 p-5 lg:sticky lg:top-20")} aria-labelledby={`${f}-summary`}>
          <h2 id={`${f}-summary`} className="font-display text-base font-bold">
            Summary
          </h2>
          <dl className="flex flex-col gap-2 text-sm">
            <Sum label="Subtotal" value={formatCents(totals.subtotal)} />
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-1.5 text-muted">
                <label htmlFor={`${f}-tax`}>Tax</label>
                {editable ? (
                  <span className="relative">
                    <input
                      id={`${f}-tax`}
                      type="number"
                      min={0}
                      max={30}
                      step={0.01}
                      className={cn(
                        "h-7 w-[4.75rem] rounded-md border border-line bg-bg pl-2 pr-6 text-right text-xs tabular-nums text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20",
                        tried && !(inv.taxRate >= 0 && inv.taxRate <= 30) && "border-critical",
                      )}
                      value={Number.isNaN(inv.taxRate) ? "" : inv.taxRate}
                      onChange={(e) => set("taxRate", e.target.valueAsNumber)}
                    />
                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs">%</span>
                  </span>
                ) : (
                  <span id={`${f}-tax`} className="tabular-nums">
                    ({inv.taxRate}%)
                  </span>
                )}
              </dt>
              <dd className="tabular-nums">{formatCents(totals.tax)}</dd>
            </div>
            <p className="-mt-1 text-xs text-muted">
              {totals.taxable ? `On ${formatCents(totals.taxable)} of taxable supplies.` : "No taxable lines. Medical services are exempt."}
            </p>
            <div className="my-1 h-px bg-line" />
            <Sum label="Total" value={formatCents(totals.total)} strong />
            {inv.state !== "draft" && (
              <>
                <Sum label="Paid" value={totals.paid ? `−${formatCents(totals.paid)}` : formatCents(0)} />
                <div className="my-1 h-px bg-line" />
                <Sum label="Balance due" value={formatCents(totals.balance)} strong tone={status === "overdue" ? "critical" : undefined} />
              </>
            )}
          </dl>

          {editable && tried && problems.length > 0 && (
            <div role="alert" className="rounded-md bg-critical/10 px-3 py-2.5 text-sm text-critical">
              <p className="flex items-center gap-1.5 font-medium">
                <CircleAlert className="size-4 shrink-0" aria-hidden="true" /> Can&apos;t issue yet
              </p>
              <ul className="mt-1 list-disc pl-6">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          {editable && <p className="text-xs text-muted">Issuing locks the line items. To change an issued invoice, void it and issue a new one.</p>}
        </aside>
      </div>

      {paying && inv.id && (
        <PaymentDialog
          balance={totals.balance}
          insurance={patient?.insurance ?? null}
          today={today}
          onClose={() => setPaying(false)}
          onSave={async (p) => {
            const res = await recordPayment(inv.id!, p);
            if (!res.ok) return res.error;
            setPaying(false);
            toast.success(`${formatCents(p.amountCents)} recorded on ${inv.number}`);
            return null;
          }}
        />
      )}
      <ConfirmVoid
        open={voiding}
        number={inv.number ?? ""}
        pending={pending}
        onClose={() => setVoiding(false)}
        onConfirm={() =>
          startTransition(async () => {
            const res = await voidInvoice(inv.id!);
            if (!res.ok) return void toast.error(res.error);
            setVoiding(false);
            toast.success(`${inv.number} voided`);
          })
        }
      />
    </div>
  );
}

/* ---------- Pieces ---------- */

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

function Sum({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "critical" }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className={strong ? "font-semibold" : "text-muted"}>{label}</dt>
      <dd className={cn("tabular-nums", strong && "font-display text-lg font-bold", tone === "critical" && "text-critical")}>{value}</dd>
    </div>
  );
}

/** Money input that keeps the text the user typed and reports cents while it parses. */
function PriceInput({ label, cents, onChange }: { label: string; cents: number; onChange: (c: number) => void }) {
  const [text, setText] = useState((cents / 100).toFixed(2));
  const bad = parseCents(text) === null;
  return (
    <span className="relative w-28 sm:w-full">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted">$</span>
      <input
        aria-label={label}
        inputMode="decimal"
        className={cn(fieldClass, "pl-6 text-right tabular-nums", bad && "border-critical")}
        aria-invalid={bad || undefined}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const c = parseCents(e.target.value);
          if (c !== null) onChange(c);
        }}
        onBlur={() => !bad && setText((cents / 100).toFixed(2))}
      />
    </span>
  );
}

type NewPayment = { amountCents: number; method: PaymentMethod; date: string; reference: string };

function PaymentDialog({
  balance,
  insurance,
  today,
  onClose,
  onSave,
}: {
  balance: number;
  insurance: string | null;
  today: string;
  onClose: () => void;
  /** Resolves to an error message, or null on success. */
  onSave: (p: NewPayment) => Promise<string | null>;
}) {
  const f = useId();
  const [amount, setAmount] = useState((balance / 100).toFixed(2));
  const [method, setMethod] = useState<PaymentMethod>("card");
  const [date, setDate] = useState(today);
  const [reference, setReference] = useState("");
  const [tried, setTried] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const cents = parseCents(amount);
  const error = cents === null || cents <= 0 ? "Enter an amount more than zero." : cents > balance ? `That's more than the ${formatCents(balance)} owed.` : null;
  const shownError = (tried && error) || serverError;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setServerError(null);
    if (error) return;
    startTransition(async () => {
      const err = await onSave({ amountCents: cents!, method, date, reference: reference.trim() || (method === "insurance" ? insurance ?? "" : "") });
      if (err) setServerError(err);
    });
  };

  return (
    <Dialog.Root open onOpenChange={(o) => !o && !pending && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-surface shadow-xl">
          <form onSubmit={submit} noValidate>
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div>
                <Dialog.Title className="font-display text-lg font-bold tracking-tight">Record payment</Dialog.Title>
                <Dialog.Description className="text-sm text-muted">Balance due {formatCents(balance)}</Dialog.Description>
              </div>
              <Dialog.Close className="-mr-1.5 rounded-md p-1.5 text-muted hover:bg-sunk hover:text-ink" aria-label="Close" disabled={pending}>
                <X className="size-5" />
              </Dialog.Close>
            </div>
            <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
              <Field label="Amount" id={`${f}-amount`}>
                <span className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted">$</span>
                  <input
                    id={`${f}-amount`}
                    inputMode="decimal"
                    autoFocus
                    className={cn(fieldClass, "pl-6 tabular-nums", tried && error && "border-critical")}
                    aria-invalid={(tried && !!error) || undefined}
                    aria-describedby={shownError ? `${f}-amount-err` : undefined}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </span>
              </Field>
              <Field label="Method" id={`${f}-method`}>
                <select id={`${f}-method`} className={fieldClass} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                  {(Object.keys(paymentMethodLabel) as PaymentMethod[]).map((m) => (
                    <option key={m} value={m}>
                      {paymentMethodLabel[m]}
                    </option>
                  ))}
                </select>
              </Field>
              {shownError && (
                <p id={`${f}-amount-err`} role="alert" className="-mt-2 text-xs font-medium text-critical sm:col-span-2">
                  {shownError}
                </p>
              )}
              <Field label="Date received" id={`${f}-date`}>
                <input id={`${f}-date`} type="date" className={fieldClass} value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
              </Field>
              <Field label="Reference (optional)" id={`${f}-ref`}>
                <input
                  id={`${f}-ref`}
                  className={fieldClass}
                  maxLength={200}
                  placeholder={method === "insurance" ? insurance ?? "Claim number" : "Receipt or transaction no."}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
              <Dialog.Close className="h-9 rounded-md px-3 text-sm font-medium text-muted hover:bg-sunk hover:text-ink" disabled={pending}>
                Cancel
              </Dialog.Close>
              <button type="submit" className={btnPrimary} disabled={pending}>
                {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                Record {cents && !error ? formatCents(cents) : "payment"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ConfirmVoid({
  open,
  number,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  number: string;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && !pending && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-surface p-5 shadow-xl">
          <Dialog.Title className="font-display text-lg font-bold tracking-tight">Void {number}?</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-muted">
            The patient will no longer owe this amount. The invoice stays on file, marked void, and can&apos;t be reopened.
          </Dialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <Dialog.Close className="h-9 rounded-md px-3 text-sm font-medium text-muted hover:bg-sunk hover:text-ink" disabled={pending}>
              Keep invoice
            </Dialog.Close>
            <button type="button" className={cn(btn, "bg-critical text-white hover:opacity-90")} onClick={onConfirm} disabled={pending}>
              {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
              Void invoice
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
