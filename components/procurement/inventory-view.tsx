"use client";

import { Fragment, useId, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Minus, PackageOpen, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { btn, btnSecondary, fieldClass } from "@/components/billing/styles";
import { EmptyState, ExpiryDate, Field, FormDialog, Kpi, StockStatusBadge } from "@/components/procurement/shared";
import { addStock, adjustBatch, dispenseStock } from "@/lib/actions/procurement";
import {
  EXPIRY_WARNING_DAYS,
  expiryStatus,
  formatCents,
  formatQty,
  parseCents,
  parseQuantity,
  shortDate,
  stockStatus,
  type Batch,
  type StockLevel,
  type StockStatus,
  type SupplierRef,
} from "@/lib/procurement";
import { cn } from "@/lib/utils";

type Row = StockLevel & { status: StockStatus };
type Filter = "all" | "reorder" | "expiring" | "expired";

const filters: { id: Filter; label: string; test: (r: Row, today: string) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "reorder", label: "Needs reorder", test: (r) => r.status === "out" || r.status === "reorder" },
  {
    id: "expiring",
    label: `Expiring in ${EXPIRY_WARNING_DAYS} days`,
    test: (r, today) => r.batches.some((b) => expiryStatus(b.expiryDate, today) === "soon"),
  },
  { id: "expired", label: "Expired stock", test: (r) => r.expiredQuantity > 0 },
];

type DialogState =
  | { kind: "dispense"; row: Row }
  | { kind: "add"; row: Row }
  | { kind: "adjust"; row: Row; batch: Batch; mode: "adjustment" | "write_off" }
  | null;

const th = "px-4 py-2.5 font-medium";
const td = "px-4 py-3";

export function InventoryView({ rows: input, suppliers, today, clinicName }: { rows: StockLevel[]; suppliers: SupplierRef[]; today: string; clinicName: string }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<DialogState>(null);

  const supplierName = useMemo(() => Object.fromEntries(suppliers.map((s) => [s.id, s.name])), [suppliers]);
  const rows = useMemo<Row[]>(() => input.map((r) => ({ ...r, status: stockStatus(r, today) })), [input, today]);

  const kpis = useMemo(() => {
    const soon = rows.flatMap((r) => r.batches).filter((b) => expiryStatus(b.expiryDate, today) === "soon");
    return {
      products: rows.filter((r) => r.product.active).length,
      reorder: rows.filter((r) => r.status === "out" || r.status === "reorder").length,
      out: rows.filter((r) => r.status === "out").length,
      soonBatches: soon.length,
      expiredUnits: rows.reduce((s, r) => s + r.expiredQuantity, 0),
      expiredProducts: rows.filter((r) => r.expiredQuantity > 0).length,
      value: rows.reduce((s, r) => s + r.stockValueCents, 0),
    };
  }, [rows, today]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const test = filters.find((f) => f.id === filter)!.test;
    return rows.filter(
      (r) =>
        test(r, today) &&
        (!q ||
          r.product.name.toLowerCase().includes(q) ||
          r.product.sku.toLowerCase().includes(q) ||
          r.product.category.toLowerCase().includes(q) ||
          r.batches.some((b) => b.batchNo.toLowerCase().includes(q))),
    );
  }, [rows, query, filter, today]);

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  if (rows.length === 0) {
    return (
      <EmptyState icon={PackageOpen} title={`No products at ${clinicName} yet.`}>
        <p className="max-w-sm text-sm text-muted">Add your suppliers and products first. Stock arrives when you receive a purchase order, or you can enter opening balances here.</p>
        <Link href="/procurement/products" className={cn(btnSecondary, "mt-1")}>
          Go to products
        </Link>
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line shadow-sm lg:grid-cols-4">
        <Kpi label="Products stocked" value={formatQty(kpis.products)} detail={`Stock value ${formatCents(kpis.value)}`} />
        <Kpi
          label="Need reordering"
          value={formatQty(kpis.reorder)}
          detail={kpis.out ? `${kpis.out} out of stock` : "At or below reorder point"}
          tone={kpis.out ? "critical" : kpis.reorder ? "warn" : undefined}
        />
        <Kpi label="Batches expiring soon" value={formatQty(kpis.soonBatches)} detail={`Within ${EXPIRY_WARNING_DAYS} days`} tone={kpis.soonBatches ? "warn" : undefined} />
        <Kpi
          label="Expired, not written off"
          value={formatQty(kpis.expiredUnits)}
          detail={kpis.expiredProducts ? `Units across ${kpis.expiredProducts} ${kpis.expiredProducts === 1 ? "product" : "products"}` : "Nothing to write off"}
          tone={kpis.expiredUnits ? "critical" : undefined}
        />
      </dl>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:max-w-xs">
          <label htmlFor="stock-search" className="sr-only">
            Search stock
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="stock-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Product, SKU, category or batch"
            className="h-10 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>
        <div role="radiogroup" aria-label="Filter stock" className="flex flex-wrap gap-1.5">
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
              <span className="tabular-nums opacity-70">{rows.filter((r) => f.test(r, today)).length}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-auto rounded-xl border border-line bg-surface shadow-sm">
        <table className="w-full min-w-[64rem] text-left text-sm">
          <caption className="sr-only">Stock by product. Expand a product to see its batches.</caption>
          <thead className="border-b border-line bg-sunk text-xs text-muted">
            <tr>
              <th scope="col" className={cn(th, "w-10")}>
                <span className="sr-only">Batches</span>
              </th>
              <th scope="col" className={th}>
                Product
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                On hand
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                Reorder point
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                On order
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                Used, 30 days
              </th>
              <th scope="col" className={th}>
                Next expiry
              </th>
              <th scope="col" className={th}>
                Status
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((r) => {
              const expanded = open.has(r.product.id);
              const p = r.product;
              return (
                <Fragment key={p.id}>
                  <tr className={cn(expanded && "bg-sunk/40")}>
                    <td className={cn(td, "pr-0")}>
                      <button
                        type="button"
                        onClick={() => toggle(p.id)}
                        aria-expanded={expanded}
                        aria-controls={`batches-${p.id}`}
                        aria-label={`${expanded ? "Hide" : "Show"} batches for ${p.name}`}
                        className="rounded-md p-1 text-muted hover:bg-sunk hover:text-ink"
                      >
                        {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                      </button>
                    </td>
                    <td className={td}>
                      <div className="font-medium">
                        {p.name}
                        {!p.active && <span className="ml-2 rounded bg-sunk px-1.5 py-0.5 text-xs font-normal text-muted">Inactive</span>}
                      </div>
                      <div className="text-xs text-muted">
                        <span className="font-mono">{p.sku}</span>
                        {p.category && <> · {p.category}</>}
                        {p.defaultSupplierId && supplierName[p.defaultSupplierId] && <> · {supplierName[p.defaultSupplierId]}</>}
                      </div>
                    </td>
                    <td className={cn(td, "text-right tabular-nums")}>
                      <span className={cn("font-semibold", r.status === "out" && "text-critical")}>{formatQty(r.onHand)}</span>{" "}
                      <span className="text-xs text-muted">{p.unit}</span>
                      {r.expiredQuantity > 0 && <div className="text-xs text-critical">+{formatQty(r.expiredQuantity)} expired</div>}
                    </td>
                    <td className={cn(td, "text-right tabular-nums text-muted")}>{p.reorderPoint ? formatQty(p.reorderPoint) : "—"}</td>
                    <td className={cn(td, "text-right tabular-nums")}>
                      {r.onOrder ? formatQty(r.onOrder) : <span className="text-muted">—</span>}
                      {r.inDraft > 0 && <div className="text-xs text-muted">{formatQty(r.inDraft)} in drafts</div>}
                    </td>
                    <td className={cn(td, "text-right tabular-nums text-muted")}>{formatQty(r.dispensed30d)}</td>
                    <td className={td}>{r.nextExpiry ? <ExpiryDate date={r.nextExpiry} today={today} /> : <span className="text-muted">—</span>}</td>
                    <td className={td}>
                      <StockStatusBadge status={r.status} />
                    </td>
                    <td className={cn(td, "whitespace-nowrap text-right")}>
                      <div className="inline-flex gap-1.5">
                        <button type="button" className={cn(btnSecondary, "h-8 px-2.5")} disabled={r.onHand <= 0} onClick={() => setDialog({ kind: "dispense", row: r })}>
                          <Minus className="size-3.5" aria-hidden="true" />
                          Dispense<span className="sr-only"> {p.name}</span>
                        </button>
                        <button type="button" className={cn(btnSecondary, "h-8 px-2.5")} onClick={() => setDialog({ kind: "add", row: r })}>
                          <Plus className="size-3.5" aria-hidden="true" />
                          Add stock<span className="sr-only"> for {p.name}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                  {expanded && (
                    <tr id={`batches-${p.id}`} className="bg-sunk/40">
                      <td />
                      <td colSpan={8} className="px-4 pb-4 pt-0">
                        <BatchTable row={r} today={today} onAdjust={(batch, mode) => setDialog({ kind: "adjust", row: r, batch, mode })} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {visible.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
            <PackageOpen className="size-8 text-muted/60" aria-hidden="true" />
            <p className="font-medium">No products match {query ? <>“{query}”</> : "this filter"}.</p>
          </div>
        )}
      </div>

      {dialog?.kind === "dispense" && <DispenseDialog row={dialog.row} onClose={() => setDialog(null)} />}
      {dialog?.kind === "add" && <AddStockDialog row={dialog.row} today={today} onClose={() => setDialog(null)} />}
      {dialog?.kind === "adjust" && <AdjustDialog row={dialog.row} batch={dialog.batch} mode={dialog.mode} today={today} onClose={() => setDialog(null)} />}
    </div>
  );
}

function BatchTable({ row, today, onAdjust }: { row: Row; today: string; onAdjust: (b: Batch, mode: "adjustment" | "write_off") => void }) {
  if (!row.batches.length) return <p className="rounded-lg border border-line bg-surface px-4 py-3 text-sm text-muted">No stock on the shelf.</p>;
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Batches of {row.product.name}, earliest expiry first</caption>
        <thead className="border-b border-line text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Batch
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Expiry
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Quantity
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Received
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {row.batches.map((b) => {
            const expired = expiryStatus(b.expiryDate, today) === "expired";
            return (
              <tr key={b.id}>
                <td className="px-3 py-2 font-mono text-xs">{b.batchNo}</td>
                <td className="px-3 py-2">
                  <ExpiryDate date={b.expiryDate} today={today} />
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatQty(b.quantity)} <span className="text-xs text-muted">{row.product.unit}</span>
                </td>
                <td className="px-3 py-2 tabular-nums text-muted">{shortDate(b.receivedOn)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <button type="button" className={cn(btn, "h-7 px-2 text-xs font-medium text-muted hover:bg-sunk hover:text-ink")} onClick={() => onAdjust(b, "adjustment")}>
                    Correct count<span className="sr-only"> for batch {b.batchNo}</span>
                  </button>
                  <button
                    type="button"
                    className={cn(btn, "h-7 px-2 text-xs font-medium", expired ? "text-critical hover:bg-critical/10" : "text-muted hover:bg-sunk hover:text-ink")}
                    onClick={() => onAdjust(b, "write_off")}
                  >
                    Write off<span className="sr-only"> batch {b.batchNo}</span>
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Dialogs ---------- */

function DispenseDialog({ row, onClose }: { row: Row; onClose: () => void }) {
  const f = useId();
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const n = parseQuantity(qty);
  const { product: p } = row;

  const submit = () => {
    if (!n || n < 1) return setError("Enter a quantity of 1 or more.");
    if (n > row.onHand) return setError(`Only ${formatQty(row.onHand)} ${p.unit} in date.`);
    setError(null);
    start(async () => {
      const res = await dispenseStock(p.id, n, note);
      if (!res.ok) return setError(res.error);
      toast.success(`Dispensed ${formatQty(n)} ${p.unit} of ${p.name}`);
      onClose();
    });
  };

  return (
    <FormDialog
      title={`Dispense ${p.name}`}
      description={`${formatQty(row.onHand)} ${p.unit} in date. Taken from the batch that expires first.`}
      submitLabel="Dispense"
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="grid gap-4">
        <Field label={`Quantity (${p.unit})`} id={`${f}-qty`}>
          <input id={`${f}-qty`} inputMode="numeric" autoFocus className={cn(fieldClass, "tabular-nums")} value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="Note (optional)" id={`${f}-note`} hint="Prescription number, patient MRN or ward.">
          <input id={`${f}-note`} className={fieldClass} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </FormDialog>
  );
}

function AddStockDialog({ row, today, onClose }: { row: Row; today: string; onClose: () => void }) {
  const f = useId();
  const { product: p } = row;
  const [batchNo, setBatchNo] = useState("");
  const [expiry, setExpiry] = useState("");
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState((p.unitCostCents / 100).toFixed(2));
  const [reason, setReason] = useState("Opening balance");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () => {
    const n = parseQuantity(qty);
    const c = parseCents(cost);
    if (!batchNo.trim()) return setError("Enter the batch number.");
    if (p.tracksExpiry && !expiry) return setError("Enter the expiry date.");
    if (expiry && expiry < today) return setError("That batch has already expired. Expired stock can't be booked in.");
    if (!n || n < 1) return setError("Enter a quantity of 1 or more.");
    if (c === null) return setError("Enter a valid unit cost.");
    if (reason.trim().length < 3) return setError("Give a reason.");
    setError(null);
    start(async () => {
      const res = await addStock({ productId: p.id, batchNo, expiryDate: expiry || null, quantity: n, unitCostCents: c, reason });
      if (!res.ok) return setError(res.error);
      toast.success(`Added ${formatQty(n)} ${p.unit} of ${p.name}`);
      onClose();
    });
  };

  return (
    <FormDialog
      title={`Add stock: ${p.name}`}
      description="For opening balances or stock found in a count. Deliveries should be received against their purchase order."
      submitLabel="Add stock"
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Batch number" id={`${f}-batch`}>
          <input id={`${f}-batch`} autoFocus className={cn(fieldClass, "font-mono")} maxLength={60} value={batchNo} onChange={(e) => setBatchNo(e.target.value)} />
        </Field>
        <Field label={p.tracksExpiry ? "Expiry date" : "Expiry date (optional)"} id={`${f}-exp`}>
          <input id={`${f}-exp`} type="date" min={today} className={fieldClass} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </Field>
        <Field label={`Quantity (${p.unit})`} id={`${f}-qty`}>
          <input id={`${f}-qty`} inputMode="numeric" className={cn(fieldClass, "tabular-nums")} value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label={`Unit cost (per ${p.unit})`} id={`${f}-cost`}>
          <input id={`${f}-cost`} inputMode="decimal" className={cn(fieldClass, "tabular-nums")} value={cost} onChange={(e) => setCost(e.target.value)} />
        </Field>
        <Field label="Reason" id={`${f}-reason`} className="sm:col-span-2">
          <input id={`${f}-reason`} className={fieldClass} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </FormDialog>
  );
}

function AdjustDialog({ row, batch, mode, today, onClose }: { row: Row; batch: Batch; mode: "adjustment" | "write_off"; today: string; onClose: () => void }) {
  const f = useId();
  const { product: p } = row;
  const writeOff = mode === "write_off";
  const [value, setValue] = useState(String(batch.quantity));
  const [reason, setReason] = useState(writeOff ? (expiryStatus(batch.expiryDate, today) === "expired" ? "Expired" : "") : "Stock count");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const n = parseQuantity(value);
  const delta = n === null ? null : writeOff ? -n : n - batch.quantity;

  const submit = () => {
    if (n === null) return setError(writeOff ? "Enter how many to write off." : "Enter the quantity you counted.");
    if (writeOff && (n < 1 || n > batch.quantity)) return setError(`Write off between 1 and ${formatQty(batch.quantity)}.`);
    if (!writeOff && delta === 0) return setError("That's the same as the current quantity.");
    if (reason.trim().length < 3) return setError("Give a reason for this change.");
    setError(null);
    start(async () => {
      const res = await adjustBatch({ batchId: batch.id, delta: delta!, kind: mode, reason });
      if (!res.ok) return setError(res.error);
      toast.success(writeOff ? `Wrote off ${formatQty(n)} ${p.unit} from batch ${batch.batchNo}` : `Batch ${batch.batchNo} now has ${formatQty(n)} ${p.unit}`);
      onClose();
    });
  };

  return (
    <FormDialog
      title={writeOff ? `Write off from batch ${batch.batchNo}` : `Correct count: batch ${batch.batchNo}`}
      description={`${p.name}. ${formatQty(batch.quantity)} ${p.unit} recorded.`}
      submitLabel={writeOff ? "Write off" : "Save count"}
      tone={writeOff ? "critical" : undefined}
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="grid gap-4">
        <Field
          label={writeOff ? `Quantity to write off (${p.unit})` : `Quantity counted (${p.unit})`}
          id={`${f}-qty`}
          hint={!writeOff && delta ? `${delta > 0 ? "+" : ""}${formatQty(delta)} ${p.unit} compared with the record.` : undefined}
        >
          <input id={`${f}-qty`} inputMode="numeric" autoFocus className={cn(fieldClass, "tabular-nums")} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="Reason" id={`${f}-reason`} hint="Kept in the stock history.">
          <input
            id={`${f}-reason`}
            className={fieldClass}
            maxLength={500}
            placeholder={writeOff ? "Expired, damaged, recalled…" : "Stock count"}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
      </div>
    </FormDialog>
  );
}
