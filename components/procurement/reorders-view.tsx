"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert, ClipboardCheck, Clock, FilePen, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { btnPrimary, card, fieldClass } from "@/components/billing/styles";
import { EmptyState } from "@/components/procurement/shared";
import { createReorderDrafts } from "@/lib/actions/procurement";
import { formatCents, formatQty, parseQuantity, type ReorderSuggestion, type SupplierRef } from "@/lib/procurement";
import { cn } from "@/lib/utils";

type Choice = { selected: boolean; supplierId: string; qty: string };

const th = "px-3 py-2.5 font-medium";
const td = "px-3 py-3 align-top";

export function ReordersView({ suggestions, suppliers, clinicName }: { suggestions: ReorderSuggestion[]; suppliers: SupplierRef[]; clinicName: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tried, setTried] = useState(false);
  const activeSupplier = useMemo(() => new Set(suppliers.map((s) => s.id)), [suppliers]);
  const [picks, setPicks] = useState<Record<string, Choice>>(() =>
    Object.fromEntries(
      suggestions.map((s) => [
        s.productId,
        {
          // Don't preselect products that already have enough in a draft order.
          selected: s.inDraft < s.suggestedQuantity,
          supplierId: s.defaultSupplierId && activeSupplier.has(s.defaultSupplierId) ? s.defaultSupplierId : "",
          qty: String(s.suggestedQuantity),
        },
      ]),
    ),
  );

  const set = (id: string, patch: Partial<Choice>) => setPicks((p) => ({ ...p, [id]: { ...p[id], ...patch } }));
  const chosen = suggestions.filter((s) => picks[s.productId]?.selected);
  const invalid = (s: ReorderSuggestion) => {
    const p = picks[s.productId];
    const n = parseQuantity(p.qty);
    return !p.supplierId || !n || n < 1;
  };
  const total = chosen.reduce((sum, s) => sum + (parseQuantity(picks[s.productId].qty) ?? 0) * s.unitCostCents, 0);
  const supplierCount = new Set(chosen.map((s) => picks[s.productId].supplierId).filter(Boolean)).size;
  const allSelected = suggestions.length > 0 && chosen.length === suggestions.length;

  const create = () => {
    setTried(true);
    if (!chosen.length) return void toast.error("Select at least one product.");
    if (chosen.some(invalid)) return void toast.error("Choose a supplier and a quantity for every selected product.");
    const groups = new Map<string, { productId: string; quantity: number }[]>();
    for (const s of chosen) {
      const p = picks[s.productId];
      const list = groups.get(p.supplierId) ?? [];
      list.push({ productId: s.productId, quantity: parseQuantity(p.qty)! });
      groups.set(p.supplierId, list);
    }
    start(async () => {
      const res = await createReorderDrafts([...groups].map(([supplierId, lines]) => ({ supplierId, lines })));
      if (!res.ok) return void toast.error(res.error);
      toast.success(
        res.orders.length === 1 ? `Draft ${res.orders[0].number} created` : `${res.orders.length} draft orders created: ${res.orders.map((o) => o.number).join(", ")}`,
      );
      router.push(res.orders.length === 1 ? `/procurement/orders/${res.orders[0].id}` : "/procurement/orders");
    });
  };

  if (!suggestions.length) {
    return (
      <EmptyState icon={ClipboardCheck} title={`Nothing needs reordering at ${clinicName}.`}>
        <p className="max-w-md text-sm text-muted">
          Every active product is above its reorder point, counting stock already on approved or sent orders, and won&apos;t run out before a new delivery could arrive.
        </p>
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <details className={cn(card, "px-4 py-3 text-sm")}>
        <summary className="cursor-pointer font-medium">How suggestions are worked out</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          <li>
            <strong className="font-medium text-ink">Stock position</strong> is in-date stock on the shelf plus quantities on approved or sent orders. Drafts aren&apos;t counted, but
            are shown so nothing is ordered twice.
          </li>
          <li>A product is listed when its stock position is at or below its reorder point, or when, at the rate it was dispensed over the last 30 days, it would run out before an order placed today arrives.</li>
          <li>
            The suggested quantity covers the supplier&apos;s lead time plus 30 more days of use, on top of the reorder point. It&apos;s never less than the product&apos;s minimum
            order.
          </li>
        </ul>
      </details>

      <div className="overflow-auto rounded-xl border border-line bg-surface shadow-sm">
        <table className="w-full min-w-[68rem] text-left text-sm">
          <caption className="sr-only">Suggested reorders. Select products, then create draft purchase orders.</caption>
          <thead className="border-b border-line bg-sunk text-xs text-muted">
            <tr>
              <th scope="col" className={cn(th, "w-10 pl-4")}>
                <input
                  type="checkbox"
                  aria-label="Select all"
                  className="size-4 accent-[var(--accent)]"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = chosen.length > 0 && !allSelected;
                  }}
                  onChange={(e) => setPicks((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { ...v, selected: e.target.checked }])))}
                />
              </th>
              <th scope="col" className={th}>
                Product
              </th>
              <th scope="col" className={th}>
                Why
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                On hand
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                On order
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                Used, 30 days
              </th>
              <th scope="col" className={cn(th, "w-32")}>
                Order qty
              </th>
              <th scope="col" className={cn(th, "w-52")}>
                Supplier
              </th>
              <th scope="col" className={cn(th, "pr-4 text-right")}>
                Est. cost
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {suggestions.map((s) => {
              const p = picks[s.productId];
              const n = parseQuantity(p.qty);
              const showErr = tried && p.selected;
              return (
                <tr key={s.productId} className={cn(!p.selected && "text-muted")}>
                  <td className={cn(td, "pl-4")}>
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 accent-[var(--accent)]"
                      aria-label={`Order ${s.name}`}
                      checked={p.selected}
                      onChange={(e) => set(s.productId, { selected: e.target.checked })}
                    />
                  </td>
                  <td className={td}>
                    <div className={cn("font-medium", p.selected && "text-ink")}>{s.name}</div>
                    <div className="font-mono text-xs text-muted">{s.sku}</div>
                  </td>
                  <td className={td}>
                    <div className="flex flex-col items-start gap-1">
                      {s.belowReorderPoint && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-2 py-0.5 text-xs font-medium text-warn">
                          <CircleAlert className="size-3" aria-hidden="true" />
                          At or below reorder point ({formatQty(s.reorderPoint)})
                        </span>
                      )}
                      {s.runsOutBeforeDelivery && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-critical/10 px-2 py-0.5 text-xs font-medium text-critical">
                          <Clock className="size-3" aria-hidden="true" />
                          {s.daysOfCover === 0 ? "Out now" : `Runs out in ~${s.daysOfCover} days`}; delivery takes {s.leadDays}
                        </span>
                      )}
                      {s.inDraft > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sunk px-2 py-0.5 text-xs font-medium text-muted">
                          <FilePen className="size-3" aria-hidden="true" />
                          {formatQty(s.inDraft)} already in draft orders
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={cn(td, "text-right tabular-nums")}>
                    {formatQty(s.onHand)} <span className="text-xs text-muted">{s.unit}</span>
                  </td>
                  <td className={cn(td, "text-right tabular-nums")}>{s.onOrder ? formatQty(s.onOrder) : "—"}</td>
                  <td className={cn(td, "text-right tabular-nums")}>
                    {formatQty(s.dispensed30d)}
                    {s.dispensed30d > 0 && <div className="text-xs text-muted">{s.dailyUse.toLocaleString("en-US", { maximumFractionDigits: 1 })}/day</div>}
                  </td>
                  <td className={td}>
                    <input
                      aria-label={`Quantity of ${s.name} to order, in ${s.unit}`}
                      inputMode="numeric"
                      className={cn(fieldClass, "h-9 text-right tabular-nums", showErr && (!n || n < 1) && "border-critical")}
                      value={p.qty}
                      disabled={!p.selected}
                      onChange={(e) => set(s.productId, { qty: e.target.value })}
                    />
                    {n !== s.suggestedQuantity && (
                      <button type="button" className="mt-1 text-xs text-accent hover:underline" disabled={!p.selected} onClick={() => set(s.productId, { qty: String(s.suggestedQuantity) })}>
                        Suggested: {formatQty(s.suggestedQuantity)}
                      </button>
                    )}
                  </td>
                  <td className={td}>
                    <select
                      aria-label={`Supplier for ${s.name}`}
                      className={cn(fieldClass, "h-9", showErr && !p.supplierId && "border-critical")}
                      value={p.supplierId}
                      disabled={!p.selected}
                      onChange={(e) => set(s.productId, { supplierId: e.target.value })}
                    >
                      <option value="">Choose supplier…</option>
                      {suppliers.map((sup) => (
                        <option key={sup.id} value={sup.id}>
                          {sup.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={cn(td, "pr-4 text-right tabular-nums")}>{n ? formatCents(n * s.unitCostCents) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {suppliers.length === 0 && (
        <p className="text-sm text-muted">
          There are no active suppliers yet. <Link href="/procurement/suppliers" className="font-medium text-accent hover:underline">Add a supplier</Link> to create orders.
        </p>
      )}

      <div className={cn(card, "sticky bottom-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3")}>
        <p className="text-sm tabular-nums text-muted">
          {chosen.length ? (
            <>
              <strong className="font-semibold text-ink">{chosen.length}</strong> {chosen.length === 1 ? "product" : "products"}
              {supplierCount > 0 && (
                <>
                  {" "}
                  from <strong className="font-semibold text-ink">{supplierCount}</strong> {supplierCount === 1 ? "supplier" : "suppliers"}
                </>
              )}{" "}
              · estimated <strong className="font-semibold text-ink">{formatCents(total)}</strong>
            </>
          ) : (
            "Select products to order."
          )}
        </p>
        <button type="button" className={btnPrimary} disabled={pending || !chosen.length} onClick={create}>
          {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
          {supplierCount > 1 ? `Create ${supplierCount} draft orders` : "Create draft order"}
        </button>
      </div>
    </div>
  );
}
