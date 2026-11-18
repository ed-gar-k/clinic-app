"use client";

import { useId, useState, useTransition } from "react";
import { Pencil, Plus, Truck } from "lucide-react";
import { toast } from "sonner";
import { btnPrimary, fieldClass } from "@/components/billing/styles";
import { EmptyState, Field, FormDialog } from "@/components/procurement/shared";
import { saveSupplier } from "@/lib/actions/procurement";
import { parseQuantity, type Supplier } from "@/lib/procurement";
import { cn } from "@/lib/utils";

type Draft = Omit<Supplier, "id"> & { id: string | null };

const blank: Draft = { id: null, name: "", contactName: "", email: "", phone: "", leadTimeDays: 7, notes: "", active: true };
const th = "px-4 py-2.5 font-medium";
const td = "px-4 py-3";

export function SuppliersView({ rows, clinicName }: { rows: Supplier[]; clinicName: string }) {
  const [editing, setEditing] = useState<Draft | null>(null);

  return (
    <div className="flex flex-col gap-4">
      {rows.length === 0 ? (
        <EmptyState icon={Truck} title={`No suppliers at ${clinicName} yet.`}>
          <p className="max-w-sm text-sm text-muted">Add the companies you order from. Their lead times decide how early products are suggested for reorder.</p>
          <button type="button" className={cn(btnPrimary, "mt-1")} onClick={() => setEditing(blank)}>
            <Plus className="size-4" aria-hidden="true" /> Add supplier
          </button>
        </EmptyState>
      ) : (
        <>
          <div className="flex justify-end">
            <button type="button" className={btnPrimary} onClick={() => setEditing(blank)}>
              <Plus className="size-4" aria-hidden="true" /> Add supplier
            </button>
          </div>
          <div className="overflow-auto rounded-xl border border-line bg-surface shadow-sm">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <caption className="sr-only">Suppliers</caption>
              <thead className="border-b border-line bg-sunk text-xs text-muted">
                <tr>
                  <th scope="col" className={th}>
                    Supplier
                  </th>
                  <th scope="col" className={th}>
                    Contact
                  </th>
                  <th scope="col" className={cn(th, "text-right")}>
                    Lead time
                  </th>
                  <th scope="col" className={cn(th, "text-right")}>
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((s) => (
                  <tr key={s.id} className={cn(!s.active && "text-muted")}>
                    <td className={td}>
                      <div className="font-medium">
                        {s.name}
                        {!s.active && <span className="ml-2 rounded bg-sunk px-1.5 py-0.5 text-xs font-normal">Inactive</span>}
                      </div>
                      {s.notes && <div className="line-clamp-1 text-xs text-muted">{s.notes}</div>}
                    </td>
                    <td className={td}>
                      {s.contactName && <div>{s.contactName}</div>}
                      <div className="text-xs text-muted">
                        {s.email && (
                          <a href={`mailto:${s.email}`} className="hover:text-accent hover:underline">
                            {s.email}
                          </a>
                        )}
                        {s.email && s.phone && " · "}
                        {s.phone}
                      </div>
                      {!s.contactName && !s.email && !s.phone && <span className="text-muted">—</span>}
                    </td>
                    <td className={cn(td, "text-right tabular-nums")}>
                      {s.leadTimeDays} {s.leadTimeDays === 1 ? "day" : "days"}
                    </td>
                    <td className={cn(td, "text-right")}>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-muted hover:bg-sunk hover:text-ink"
                        onClick={() => setEditing(s)}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" /> Edit<span className="sr-only"> {s.name}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {editing && <SupplierDialog initial={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function SupplierDialog({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const f = useId();
  const [s, setS] = useState(initial);
  const [lead, setLead] = useState(String(initial.leadTimeDays));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setS((x) => ({ ...x, [k]: v }));

  const submit = () => {
    const n = parseQuantity(lead);
    if (!s.name.trim()) return setError("Enter the supplier's name.");
    if (n === null || n > 180) return setError("Lead time must be 0 to 180 days.");
    setError(null);
    start(async () => {
      const res = await saveSupplier({ ...s, leadTimeDays: n });
      if (!res.ok) return setError(res.error);
      toast.success(s.id ? `${s.name.trim()} updated` : `${s.name.trim()} added`);
      onClose();
    });
  };

  return (
    <FormDialog title={s.id ? `Edit ${initial.name}` : "Add supplier"} submitLabel={s.id ? "Save changes" : "Add supplier"} pending={pending} error={error} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" id={`${f}-name`} className="sm:col-span-2">
          <input id={`${f}-name`} autoFocus className={fieldClass} maxLength={120} value={s.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Contact person" id={`${f}-contact`}>
          <input id={`${f}-contact`} className={fieldClass} maxLength={120} value={s.contactName} onChange={(e) => set("contactName", e.target.value)} />
        </Field>
        <Field label="Phone" id={`${f}-phone`}>
          <input id={`${f}-phone`} type="tel" className={fieldClass} maxLength={60} value={s.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="Email" id={`${f}-email`}>
          <input id={`${f}-email`} type="email" className={fieldClass} maxLength={200} value={s.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
        <Field label="Lead time (days)" id={`${f}-lead`} hint="From sending an order to it arriving.">
          <input id={`${f}-lead`} inputMode="numeric" className={cn(fieldClass, "tabular-nums")} value={lead} onChange={(e) => setLead(e.target.value)} />
        </Field>
        <Field label="Notes" id={`${f}-notes`} className="sm:col-span-2">
          <textarea id={`${f}-notes`} rows={2} maxLength={2000} className={cn(fieldClass, "h-auto py-2")} value={s.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={s.active} onChange={(e) => set("active", e.target.checked)} />
          Active (can be chosen on new orders)
        </label>
      </div>
    </FormDialog>
  );
}
