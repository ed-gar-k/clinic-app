"use client";

import { useId, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Ban, LoaderCircle, PackageCheck, Plus, RotateCcw, Send, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { btn, btnPrimary, btnSecondary, card, fieldClass } from "@/components/billing/styles";
import { Field, FormDialog, PoStateBadge } from "@/components/procurement/shared";
import { deleteDraftOrder, receiveOrder, saveOrder, setOrderState } from "@/lib/actions/procurement";
import {
  addDays,
  formatCents,
  formatQty,
  newKey,
  parseCents,
  parseQuantity,
  poTotal,
  shortDate,
  type PoHistory,
  type PoLine,
  type ProductRef,
  type PurchaseOrder,
  type SupplierRef,
} from "@/lib/procurement";
import { cn } from "@/lib/utils";

type Props = {
  initial: PurchaseOrder;
  history: PoHistory | null;
  products: ProductRef[];
  suppliers: SupplierRef[];
  canApprove: boolean;
  today: string;
};

/** Remounts whenever the server sends a newer copy, so local state never goes stale after a save. */
export function OrderEditor(props: Props) {
  return <Editor key={JSON.stringify([props.initial, props.history])} {...props} />;
}

const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

function Editor({ initial, history, products, suppliers, canApprove, today }: Props) {
  const router = useRouter();
  const f = useId();
  const [po, setPo] = useState(initial);
  const [tried, setTried] = useState(false);
  const [dialog, setDialog] = useState<"receive" | "cancel" | "delete" | null>(null);
  const [pending, start] = useTransition();

  const isNew = po.id === null;
  const editable = po.state === "draft";
  const dirty = JSON.stringify(po) !== JSON.stringify(initial);
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const supplier = suppliers.find((s) => s.id === po.supplierId);
  const total = poTotal(po.lines);
  const supplierOptions = suppliers.filter((s) => s.active || s.id === po.supplierId);

  const set = <K extends keyof PurchaseOrder>(k: K, v: PurchaseOrder[K]) => setPo((o) => ({ ...o, [k]: v }));
  const setLine = (key: string, patch: Partial<PoLine>) => setPo((o) => ({ ...o, lines: o.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));
  const addLine = () => setPo((o) => ({ ...o, lines: [...o.lines, { key: newKey("pl"), id: null, productId: "", quantity: 1, unitCostCents: 0, receivedQuantity: null }] }));

  const chooseSupplier = (id: string) => {
    const s = suppliers.find((x) => x.id === id);
    setPo((o) => ({ ...o, supplierId: id, expectedDate: o.expectedDate ?? (s ? addDays(o.orderDate, s.leadTimeDays) : null) }));
  };

  const problems = useMemo(() => {
    const out: string[] = [];
    if (!po.supplierId) out.push("Choose a supplier.");
    if (po.lines.some((l) => !l.productId)) out.push("Choose a product for every line.");
    if (new Set(po.lines.map((l) => l.productId)).size !== po.lines.length) out.push("Each product can only appear once.");
    if (po.lines.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1)) out.push("Quantities must be whole numbers of 1 or more.");
    if (po.expectedDate && po.expectedDate < po.orderDate) out.push("Expected delivery can't be before the order date.");
    return out;
  }, [po]);

  const save = (approve: boolean) => {
    setTried(true);
    if (problems.length) return void toast.error(problems[0]);
    if (approve && !po.lines.length) return void toast.error("Add at least one product before approving.");
    start(async () => {
      const res = await saveOrder(po, approve);
      if (!res.ok) return void toast.error(res.error);
      toast.success(approve ? `${res.number} approved` : `Draft ${res.number} saved`);
      if (isNew) router.replace(`/procurement/orders/${res.id}`);
    });
  };

  const move = (to: "draft" | "sent" | "cancelled", message: string) =>
    start(async () => {
      const res = await setOrderState(po.id!, po.state, to);
      if (!res.ok) return void toast.error(res.error);
      toast.success(message);
      setDialog(null);
    });

  const subtitle = isNew
    ? "The order number is assigned when you first save."
    : {
        draft: canApprove ? "Draft. Approve it when it's ready to go to the supplier." : "Draft. A clinic administrator needs to approve it before it's sent.",
        approved: "Approved. Send it to the supplier, then mark it as sent.",
        sent: `Waiting for delivery${po.expectedDate ? `, expected ${shortDate(po.expectedDate)}` : ""}. Receive it when it arrives to add it to stock.`,
        received: "Received. The delivered quantities were added to stock.",
        cancelled: "Cancelled. Kept for the record.",
      }[po.state];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link href="/procurement/orders" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden="true" /> Purchase orders
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">{po.number ?? "New purchase order"}</h2>
            {!isNew && <PoStateBadge state={po.state} className="text-sm" />}
          </div>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {po.state === "draft" && !isNew && (
            <button type="button" className={cn(btn, "text-critical hover:bg-critical/10")} disabled={pending} onClick={() => setDialog("delete")}>
              <Trash2 className="size-4" aria-hidden="true" /> Delete draft
            </button>
          )}
          {po.state === "draft" && (
            <>
              <button type="button" className={btnSecondary} disabled={pending || (!dirty && !isNew)} onClick={() => save(false)}>
                Save draft
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={pending || !canApprove}
                title={canApprove ? undefined : "Only a clinic administrator can approve purchase orders"}
                onClick={() => save(true)}
              >
                {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="size-4" aria-hidden="true" />}
                {dirty || isNew ? "Save and approve" : "Approve"}
              </button>
            </>
          )}
          {po.state === "approved" && (
            <>
              <button type="button" className={cn(btn, "text-critical hover:bg-critical/10")} disabled={pending} onClick={() => setDialog("cancel")}>
                <Ban className="size-4" aria-hidden="true" /> Cancel order
              </button>
              <button type="button" className={btnSecondary} disabled={pending} onClick={() => move("draft", `${po.number} is a draft again`)}>
                <RotateCcw className="size-4" aria-hidden="true" /> Back to draft
              </button>
              <button type="button" className={btnPrimary} disabled={pending} onClick={() => move("sent", `${po.number} marked as sent`)}>
                {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
                Mark as sent
              </button>
            </>
          )}
          {po.state === "sent" && (
            <>
              <button type="button" className={cn(btn, "text-critical hover:bg-critical/10")} disabled={pending} onClick={() => setDialog("cancel")}>
                <Ban className="size-4" aria-hidden="true" /> Cancel order
              </button>
              <button type="button" className={btnPrimary} disabled={pending} onClick={() => setDialog("receive")}>
                <PackageCheck className="size-4" aria-hidden="true" /> Receive delivery
              </button>
            </>
          )}
        </div>
      </div>
      {po.state === "draft" && !canApprove && (
        <p className="-mt-3 text-xs text-muted">Only a clinic administrator can approve purchase orders. Save the draft and ask an administrator to approve it.</p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className={cn(card, "grid gap-4 p-5 sm:grid-cols-2")} aria-label="Order details">
            <Field label="Supplier" id={`${f}-supplier`} className="sm:col-span-2">
              {editable ? (
                <select
                  id={`${f}-supplier`}
                  className={cn(fieldClass, tried && !po.supplierId && "border-critical")}
                  value={po.supplierId}
                  onChange={(e) => chooseSupplier(e.target.value)}
                >
                  <option value="">Choose supplier…</option>
                  {supplierOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {!s.active ? " (inactive)" : ""}
                    </option>
                  ))}
                </select>
              ) : (
                <p id={`${f}-supplier`} className="text-sm font-medium">
                  {supplier?.name ?? "Unknown supplier"}
                </p>
              )}
              {editable && suppliers.length === 0 && (
                <p className="text-xs text-muted">
                  No suppliers yet. <Link href="/procurement/suppliers" className="font-medium text-accent hover:underline">Add one first</Link>.
                </p>
              )}
            </Field>
            <Field label="Order date" id={`${f}-date`}>
              <input id={`${f}-date`} type="date" className={fieldClass} value={po.orderDate} disabled={!editable} onChange={(e) => e.target.value && set("orderDate", e.target.value)} />
            </Field>
            <Field label="Expected delivery" id={`${f}-exp`} hint={supplier && editable ? `${supplier.name} usually delivers in ${supplier.leadTimeDays} days.` : undefined}>
              <input
                id={`${f}-exp`}
                type="date"
                min={po.orderDate}
                className={cn(fieldClass, tried && po.expectedDate && po.expectedDate < po.orderDate && "border-critical")}
                value={po.expectedDate ?? ""}
                disabled={!editable}
                onChange={(e) => set("expectedDate", e.target.value || null)}
              />
            </Field>
            <Field label="Notes" id={`${f}-notes`} className="sm:col-span-2">
              <textarea
                id={`${f}-notes`}
                rows={2}
                maxLength={2000}
                className={cn(fieldClass, "h-auto py-2")}
                value={po.notes}
                disabled={!editable}
                placeholder="Delivery instructions, quote reference…"
                onChange={(e) => set("notes", e.target.value)}
              />
            </Field>
          </section>

          <section className={cn(card, "overflow-hidden")} aria-labelledby={`${f}-lines`}>
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
              <h3 id={`${f}-lines`} className="font-semibold">
                Products
              </h3>
              {editable && (
                <button type="button" className={cn(btnSecondary, "h-8 px-2.5")} onClick={addLine}>
                  <Plus className="size-4" aria-hidden="true" /> Add product
                </button>
              )}
            </div>
            {po.lines.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted">
                {editable ? "No products yet. Add the products you're ordering." : "This order has no products."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <thead className="border-b border-line text-xs text-muted">
                    <tr>
                      <th scope="col" className="px-5 py-2 font-medium">
                        Product
                      </th>
                      <th scope="col" className="w-28 px-3 py-2 text-right font-medium">
                        Quantity
                      </th>
                      <th scope="col" className="w-32 px-3 py-2 text-right font-medium">
                        Unit cost
                      </th>
                      {po.state === "received" && (
                        <th scope="col" className="w-24 px-3 py-2 text-right font-medium">
                          Received
                        </th>
                      )}
                      <th scope="col" className="w-28 px-3 py-2 text-right font-medium">
                        Line total
                      </th>
                      {editable && (
                        <th scope="col" className="w-12 px-3 py-2">
                          <span className="sr-only">Remove</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {po.lines.map((l) => {
                      const p = productById.get(l.productId);
                      const dup = l.productId && po.lines.filter((x) => x.productId === l.productId).length > 1;
                      return (
                        <tr key={l.key}>
                          <td className="px-5 py-2.5">
                            {editable ? (
                              <ProductSelect
                                value={l.productId}
                                products={products}
                                supplierId={po.supplierId}
                                invalid={tried && (!l.productId || !!dup)}
                                onChange={(id) => {
                                  const np = productById.get(id);
                                  setLine(l.key, { productId: id, unitCostCents: np?.unitCostCents ?? l.unitCostCents });
                                }}
                              />
                            ) : (
                              <>
                                <div className="font-medium">{p?.name ?? "Unknown product"}</div>
                                {p && <div className="font-mono text-xs text-muted">{p.sku}</div>}
                              </>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {editable ? (
                              <QtyInput
                                label={`Quantity of ${p?.name ?? "product"}`}
                                value={l.quantity}
                                invalid={tried && (!Number.isInteger(l.quantity) || l.quantity < 1)}
                                onChange={(n) => setLine(l.key, { quantity: n })}
                              />
                            ) : (
                              <>
                                {formatQty(l.quantity)} <span className="text-xs text-muted">{p?.unit}</span>
                              </>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {editable ? (
                              <CostInput key={l.productId} label={`Unit cost of ${p?.name ?? "product"}`} cents={l.unitCostCents} onChange={(c) => setLine(l.key, { unitCostCents: c })} />
                            ) : (
                              formatCents(l.unitCostCents)
                            )}
                          </td>
                          {po.state === "received" && (
                            <td className={cn("px-3 py-2.5 text-right tabular-nums", l.receivedQuantity !== l.quantity && "font-medium text-warn")}>
                              {l.receivedQuantity === null ? "—" : formatQty(l.receivedQuantity)}
                            </td>
                          )}
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatCents(l.quantity * l.unitCostCents)}</td>
                          {editable && (
                            <td className="px-3 py-2.5 text-right">
                              <button
                                type="button"
                                className="rounded-md p-1.5 text-muted hover:bg-sunk hover:text-critical"
                                aria-label={`Remove ${p?.name ?? "line"}`}
                                onClick={() => setPo((o) => ({ ...o, lines: o.lines.filter((x) => x.key !== l.key) }))}
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex justify-end border-t border-line px-5 py-3">
              <dl className="flex items-baseline gap-3">
                <dt className="font-semibold">Total</dt>
                <dd className="font-display text-lg font-bold tabular-nums">{formatCents(total)}</dd>
              </dl>
            </div>
          </section>
        </div>

        <aside className={cn(card, "h-fit p-5")} aria-label="History">
          <h3 className="mb-3 font-semibold">History</h3>
          {history ? (
            <ol className="flex flex-col gap-3 text-sm">
              <HistoryItem label="Created" at={history.createdAt} by={history.createdBy} />
              <HistoryItem label="Approved" at={history.approvedAt} by={history.approvedBy} />
              <HistoryItem label="Sent to supplier" at={history.sentAt} />
              <HistoryItem label="Received" at={history.receivedAt} by={history.receivedBy} />
              <HistoryItem label="Cancelled" at={history.cancelledAt} />
            </ol>
          ) : (
            <p className="text-sm text-muted">Not saved yet.</p>
          )}
        </aside>
      </div>

      {dialog === "receive" && <ReceiveDialog po={po} products={productById} today={today} onClose={() => setDialog(null)} />}
      {dialog === "cancel" && (
        <FormDialog
          title={`Cancel ${po.number}?`}
          description={po.state === "sent" ? "Let the supplier know too. Nothing is added to stock." : "The order won't be sent. It stays on record as cancelled."}
          submitLabel="Cancel order"
          tone="critical"
          pending={pending}
          onClose={() => setDialog(null)}
          onSubmit={() => move("cancelled", `${po.number} cancelled`)}
        >
          <p className="text-sm text-muted">This can&apos;t be undone.</p>
        </FormDialog>
      )}
      {dialog === "delete" && (
        <FormDialog
          title={`Delete draft ${po.number}?`}
          submitLabel="Delete draft"
          tone="critical"
          pending={pending}
          onClose={() => setDialog(null)}
          onSubmit={() =>
            start(async () => {
              const res = await deleteDraftOrder(po.id!);
              if (!res.ok) return void toast.error(res.error);
              toast.success(`Draft ${po.number} deleted`);
              router.replace("/procurement/orders");
            })
          }
        >
          <p className="text-sm text-muted">The draft and its lines are removed. This can&apos;t be undone.</p>
        </FormDialog>
      )}
    </div>
  );
}

function HistoryItem({ label, at, by }: { label: string; at: string | null; by?: string | null }) {
  if (!at) return null;
  return (
    <li>
      <div className="font-medium">{label}</div>
      <div className="text-xs text-muted">
        {dateTime(at)}
        {by && <> · {by}</>}
      </div>
    </li>
  );
}

/** Products from the chosen supplier first, then everything else. Inactive products are hidden unless already chosen. */
function ProductSelect({
  value,
  products,
  supplierId,
  invalid,
  onChange,
}: {
  value: string;
  products: ProductRef[];
  supplierId: string;
  invalid: boolean;
  onChange: (id: string) => void;
}) {
  const usable = products.filter((p) => p.active || p.id === value);
  const mine = supplierId ? usable.filter((p) => p.defaultSupplierId === supplierId) : [];
  const rest = usable.filter((p) => !mine.includes(p));
  const option = (p: ProductRef) => (
    <option key={p.id} value={p.id}>
      {p.name} ({p.sku}){!p.active ? " (inactive)" : ""}
    </option>
  );
  return (
    <select aria-label="Product" className={cn(fieldClass, "h-9", invalid && "border-critical")} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose product…</option>
      {mine.length > 0 ? (
        <>
          <optgroup label="Usually from this supplier">{mine.map(option)}</optgroup>
          {rest.length > 0 && <optgroup label="Other products">{rest.map(option)}</optgroup>}
        </>
      ) : (
        rest.map(option)
      )}
    </select>
  );
}

function QtyInput({ label, value, invalid, onChange }: { label: string; value: number; invalid: boolean; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const bad = parseQuantity(text) === null || parseQuantity(text)! < 1;
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      className={cn(fieldClass, "h-9 text-right tabular-nums", (bad || invalid) && "border-critical")}
      aria-invalid={bad || invalid || undefined}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseQuantity(e.target.value);
        onChange(n ?? 0);
      }}
    />
  );
}

function CostInput({ label, cents, onChange }: { label: string; cents: number; onChange: (c: number) => void }) {
  const [text, setText] = useState((cents / 100).toFixed(2));
  const bad = parseCents(text) === null;
  return (
    <span className="relative block">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted">$</span>
      <input
        aria-label={label}
        inputMode="decimal"
        className={cn(fieldClass, "h-9 pl-6 text-right tabular-nums", bad && "border-critical")}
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

type Arrival = { qty: string; batchNo: string; expiry: string };

function ReceiveDialog({ po, products, today, onClose }: { po: PurchaseOrder; products: Map<string, ProductRef>; today: string; onClose: () => void }) {
  const [rows, setRows] = useState<Record<string, Arrival>>(() =>
    Object.fromEntries(po.lines.map((l) => [l.key, { qty: String(l.quantity), batchNo: "", expiry: "" }])),
  );
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, start] = useTransition();
  const set = (key: string, patch: Partial<Arrival>) => setRows((r) => ({ ...r, [key]: { ...r[key], ...patch } }));

  const lineError = (l: PoLine): string | null => {
    const a = rows[l.key];
    const p = products.get(l.productId);
    const n = parseQuantity(a.qty);
    if (n === null) return "Enter a quantity (0 if none arrived).";
    if (n === 0) return null;
    if (!a.batchNo.trim()) return "Enter the batch number.";
    if (p?.tracksExpiry && !a.expiry) return "Enter the expiry date.";
    if (a.expiry && a.expiry < today) return "This batch has expired. Don't book it in.";
    return null;
  };

  const submit = () => {
    setTried(true);
    const firstBad = po.lines.find(lineError);
    if (firstBad) return setError(`${products.get(firstBad.productId)?.name ?? "A product"}: ${lineError(firstBad)}`);
    if (po.lines.every((l) => parseQuantity(rows[l.key].qty) === 0)) return setError("Nothing was received. Enter the quantities that arrived, or cancel the order.");
    setError(null);
    start(async () => {
      const res = await receiveOrder(
        po.id!,
        po.lines.map((l) => ({
          lineId: l.id!,
          quantity: parseQuantity(rows[l.key].qty)!,
          batchNo: rows[l.key].batchNo,
          expiryDate: rows[l.key].expiry || null,
        })),
      );
      if (!res.ok) return setError(res.error);
      toast.success(`${po.number} received and added to stock`);
      onClose();
    });
  };

  return (
    <FormDialog
      wide
      title={`Receive ${po.number}`}
      description="Enter what actually arrived. Short deliveries are fine: enter the quantity received, or 0 if an item didn't come."
      submitLabel="Receive into stock"
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="flex flex-col divide-y divide-line">
        {po.lines.map((l) => {
          const p = products.get(l.productId);
          const a = rows[l.key];
          const err = tried ? lineError(l) : null;
          const n = parseQuantity(a.qty);
          const id = `rcv-${l.key}`;
          return (
            <fieldset key={l.key} className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[1fr_6rem_9rem_10rem]" aria-describedby={err ? `${id}-err` : undefined}>
              <legend className="sr-only">{p?.name}</legend>
              <div className="min-w-0 sm:pt-6">
                <div className="truncate font-medium">{p?.name ?? "Unknown product"}</div>
                <div className="text-xs text-muted">
                  Ordered {formatQty(l.quantity)} {p?.unit}
                </div>
              </div>
              <Field label="Received" id={`${id}-qty`}>
                <input
                  id={`${id}-qty`}
                  inputMode="numeric"
                  className={cn(fieldClass, "h-9 text-right tabular-nums", err && n === null && "border-critical")}
                  value={a.qty}
                  onChange={(e) => set(l.key, { qty: e.target.value })}
                />
              </Field>
              <Field label="Batch number" id={`${id}-batch`}>
                <input
                  id={`${id}-batch`}
                  className={cn(fieldClass, "h-9 font-mono", err && n !== 0 && !a.batchNo.trim() && "border-critical")}
                  maxLength={60}
                  disabled={n === 0}
                  value={a.batchNo}
                  onChange={(e) => set(l.key, { batchNo: e.target.value })}
                />
              </Field>
              <Field label={p?.tracksExpiry ? "Expiry date" : "Expiry (optional)"} id={`${id}-exp`}>
                <input
                  id={`${id}-exp`}
                  type="date"
                  min={today}
                  className={cn(fieldClass, "h-9", err && n !== 0 && ((p?.tracksExpiry && !a.expiry) || (a.expiry && a.expiry < today)) && "border-critical")}
                  disabled={n === 0}
                  value={a.expiry}
                  onChange={(e) => set(l.key, { expiry: e.target.value })}
                />
              </Field>
              {err && (
                <p id={`${id}-err`} className="text-xs font-medium text-critical sm:col-span-4">
                  {err}
                </p>
              )}
            </fieldset>
          );
        })}
      </div>
    </FormDialog>
  );
}
