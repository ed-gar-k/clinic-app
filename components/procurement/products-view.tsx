"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { Package, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { btnPrimary, fieldClass } from "@/components/billing/styles";
import { EmptyState, Field, FormDialog } from "@/components/procurement/shared";
import { saveProduct } from "@/lib/actions/procurement";
import { formatCents, formatQty, parseCents, parseQuantity, type Product, type SupplierRef } from "@/lib/procurement";
import { cn } from "@/lib/utils";

type Draft = Omit<Product, "id"> & { id: string | null };

const blank: Draft = {
  id: null,
  sku: "",
  name: "",
  unit: "tablet",
  category: "",
  defaultSupplierId: null,
  unitCostCents: 0,
  reorderPoint: 0,
  reorderQuantity: 0,
  tracksExpiry: true,
  active: true,
};

const th = "px-4 py-2.5 font-medium";
const td = "px-4 py-3";

export function ProductsView({ rows, suppliers, clinicName }: { rows: Product[]; suppliers: SupplierRef[]; clinicName: string }) {
  const [query, setQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Draft | null>(null);
  const supplierName = useMemo(() => Object.fromEntries(suppliers.map((s) => [s.id, s.name])), [suppliers]);
  const categories = useMemo(() => [...new Set(rows.map((r) => r.category).filter(Boolean))].sort(), [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (showInactive || r.active) &&
        (!q || r.name.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)),
    );
  }, [rows, query, showInactive]);
  const inactive = rows.filter((r) => !r.active).length;

  return (
    <div className="flex flex-col gap-4">
      {rows.length === 0 ? (
        <EmptyState icon={Package} title={`No products at ${clinicName} yet.`}>
          <p className="max-w-sm text-sm text-muted">Each clinic keeps its own catalogue, with its own reorder points.</p>
          <button type="button" className={cn(btnPrimary, "mt-1")} onClick={() => setEditing(blank)}>
            <Plus className="size-4" aria-hidden="true" /> Add product
          </button>
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:max-w-xs">
              <label htmlFor="product-search" className="sr-only">
                Search products
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                id="product-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name, SKU or category"
                className="h-10 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>
            {inactive > 0 && (
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
                Show {inactive} inactive
              </label>
            )}
            <button type="button" className={cn(btnPrimary, "sm:ml-auto")} onClick={() => setEditing(blank)}>
              <Plus className="size-4" aria-hidden="true" /> Add product
            </button>
          </div>

          <div className="overflow-auto rounded-xl border border-line bg-surface shadow-sm">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <caption className="sr-only">Product catalogue</caption>
              <thead className="border-b border-line bg-sunk text-xs text-muted">
                <tr>
                  <th scope="col" className={th}>
                    Product
                  </th>
                  <th scope="col" className={th}>
                    Usual supplier
                  </th>
                  <th scope="col" className={cn(th, "text-right")}>
                    Unit cost
                  </th>
                  <th scope="col" className={cn(th, "text-right")}>
                    Reorder point
                  </th>
                  <th scope="col" className={cn(th, "text-right")}>
                    Minimum order
                  </th>
                  <th scope="col" className={th}>
                    Expiry
                  </th>
                  <th scope="col" className={cn(th, "text-right")}>
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((p) => (
                  <tr key={p.id} className={cn(!p.active && "text-muted")}>
                    <td className={td}>
                      <div className="font-medium">
                        {p.name}
                        {!p.active && <span className="ml-2 rounded bg-sunk px-1.5 py-0.5 text-xs font-normal">Inactive</span>}
                      </div>
                      <div className="text-xs text-muted">
                        <span className="font-mono">{p.sku}</span> · per {p.unit}
                        {p.category && <> · {p.category}</>}
                      </div>
                    </td>
                    <td className={cn(td, !p.defaultSupplierId && "text-muted")}>{p.defaultSupplierId ? (supplierName[p.defaultSupplierId] ?? "—") : "—"}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{formatCents(p.unitCostCents)}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{p.reorderPoint ? formatQty(p.reorderPoint) : <span className="text-muted">Not set</span>}</td>
                    <td className={cn(td, "text-right tabular-nums text-muted")}>{p.reorderQuantity ? formatQty(p.reorderQuantity) : "—"}</td>
                    <td className={cn(td, "text-muted")}>{p.tracksExpiry ? "Tracked" : "No expiry"}</td>
                    <td className={cn(td, "text-right")}>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-muted hover:bg-sunk hover:text-ink"
                        onClick={() => setEditing(p)}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" /> Edit<span className="sr-only"> {p.name}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visible.length === 0 && <p className="px-4 py-12 text-center text-sm text-muted">No products match “{query}”.</p>}
          </div>
        </>
      )}

      {editing && <ProductDialog initial={editing} suppliers={suppliers} categories={categories} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ProductDialog({ initial, suppliers, categories, onClose }: { initial: Draft; suppliers: SupplierRef[]; categories: string[]; onClose: () => void }) {
  const f = useId();
  const [p, setP] = useState(initial);
  const [cost, setCost] = useState((initial.unitCostCents / 100).toFixed(2));
  const [rp, setRp] = useState(String(initial.reorderPoint));
  const [rq, setRq] = useState(String(initial.reorderQuantity));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setP((x) => ({ ...x, [k]: v }));
  const supplierOptions = suppliers.filter((s) => s.active || s.id === p.defaultSupplierId);

  const submit = () => {
    const c = parseCents(cost);
    const rpN = parseQuantity(rp);
    const rqN = parseQuantity(rq);
    if (!p.sku.trim()) return setError("Enter a SKU.");
    if (!p.name.trim()) return setError("Enter the product name.");
    if (!p.unit.trim()) return setError("Enter the unit it's counted in.");
    if (c === null) return setError("Enter a valid unit cost.");
    if (rpN === null) return setError("The reorder point must be a whole number (0 for none).");
    if (rqN === null) return setError("The minimum order must be a whole number (0 for none).");
    setError(null);
    start(async () => {
      const res = await saveProduct({ ...p, unitCostCents: c, reorderPoint: rpN, reorderQuantity: rqN });
      if (!res.ok) return setError(res.error);
      toast.success(p.id ? `${p.name.trim()} updated` : `${p.name.trim()} added`);
      onClose();
    });
  };

  return (
    <FormDialog wide title={p.id ? `Edit ${initial.name}` : "Add product"} submitLabel={p.id ? "Save changes" : "Add product"} pending={pending} error={error} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-6">
        <Field label="Name" id={`${f}-name`} className="sm:col-span-4">
          <input id={`${f}-name`} autoFocus className={fieldClass} maxLength={200} value={p.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="SKU" id={`${f}-sku`} className="sm:col-span-2">
          <input id={`${f}-sku`} className={cn(fieldClass, "font-mono")} maxLength={40} value={p.sku} onChange={(e) => set("sku", e.target.value)} />
        </Field>
        <Field label="Counted in" id={`${f}-unit`} hint="tablet, vial, box…" className="sm:col-span-2">
          <input id={`${f}-unit`} className={fieldClass} maxLength={30} value={p.unit} onChange={(e) => set("unit", e.target.value)} />
        </Field>
        <Field label="Category" id={`${f}-cat`} className="sm:col-span-2">
          <input id={`${f}-cat`} className={fieldClass} maxLength={60} list={`${f}-cats`} value={p.category} onChange={(e) => set("category", e.target.value)} />
          <datalist id={`${f}-cats`}>
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label={`Unit cost (per ${p.unit.trim() || "unit"})`} id={`${f}-cost`} className="sm:col-span-2">
          <input id={`${f}-cost`} inputMode="decimal" className={cn(fieldClass, "tabular-nums")} value={cost} onChange={(e) => setCost(e.target.value)} />
        </Field>
        <Field label="Usual supplier" id={`${f}-sup`} className="sm:col-span-6" hint="Used to group suggested reorders. Its lead time sets how early to reorder.">
          <select id={`${f}-sup`} className={fieldClass} value={p.defaultSupplierId ?? ""} onChange={(e) => set("defaultSupplierId", e.target.value || null)}>
            <option value="">None</option>
            {supplierOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.leadTimeDays} days){!s.active ? " (inactive)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Reorder point" id={`${f}-rp`} className="sm:col-span-3" hint="Suggest a reorder when stock plus orders falls to this. 0 to rely on usage only.">
          <input id={`${f}-rp`} inputMode="numeric" className={cn(fieldClass, "tabular-nums")} value={rp} onChange={(e) => setRp(e.target.value)} />
        </Field>
        <Field label="Minimum order" id={`${f}-rq`} className="sm:col-span-3" hint="Pack size or supplier minimum. Suggestions never go below it.">
          <input id={`${f}-rq`} inputMode="numeric" className={cn(fieldClass, "tabular-nums")} value={rq} onChange={(e) => setRq(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-3">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={p.tracksExpiry} onChange={(e) => set("tracksExpiry", e.target.checked)} />
          Batches have an expiry date
        </label>
        <label className="flex items-center gap-2 text-sm sm:col-span-3">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={p.active} onChange={(e) => set("active", e.target.checked)} />
          Active (can be ordered and is suggested)
        </label>
      </div>
    </FormDialog>
  );
}
