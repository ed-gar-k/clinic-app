"use client";

import { useEffect, useState, useTransition } from "react";
import { LoaderCircle, Search } from "lucide-react";
import { fieldClass } from "@/components/billing/styles";
import { searchPatients } from "@/lib/actions/billing";
import type { PatientRef } from "@/lib/billing";
import { cn } from "@/lib/utils";

/** Type-ahead search over the active clinic's patients (name or MRN), following the ARIA combobox pattern. */
export function PatientSearch({
  inputId,
  labelledBy,
  value,
  onChange,
  invalid,
}: {
  inputId: string;
  labelledBy: string;
  value: PatientRef | null;
  onChange: (p: PatientRef | null) => void;
  invalid: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [matches, setMatches] = useState<PatientRef[]>([]);
  const [failed, setFailed] = useState(false);
  const [searching, startSearch] = useTransition();
  const listId = `${inputId}-list`;

  // Debounced server search; the latest query wins.
  useEffect(() => {
    if (!open || value) return;
    let stale = false;
    const t = setTimeout(() => {
      startSearch(async () => {
        try {
          const found = await searchPatients(query);
          if (!stale) {
            setMatches(found);
            setFailed(false);
            setActive(0);
          }
        } catch {
          if (!stale) setFailed(true);
        }
      });
    }, 200);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [query, open, value]);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-sunk px-3 py-2">
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">{value.name}</span>
          <span className="font-mono text-xs text-muted">{value.mrn}</span>
        </span>
        <button type="button" className="shrink-0 text-sm font-medium text-accent hover:underline" onClick={() => onChange(null)}>
          Change
        </button>
      </div>
    );
  }

  const choose = (p: PatientRef) => {
    onChange(p);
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
        aria-busy={searching || undefined}
        autoComplete="off"
        placeholder="Search by name or MRN"
        className={cn(fieldClass, "pl-9 pr-9", invalid && "border-critical")}
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={(e) => {
          setQuery(e.target.value);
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
            choose(matches[active]);
          } else if (e.key === "Escape" && open) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {searching && (
        <LoaderCircle className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted" aria-hidden="true" />
      )}
      {open && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-md border border-line bg-surface p-1 shadow-lg shadow-black/10">
          {failed ? (
            <li className="px-3 py-2 text-sm text-critical">Search failed. Check your connection and try again.</li>
          ) : (
            matches.length === 0 &&
            !searching && (
              <li className="px-3 py-2 text-sm text-muted">{query.trim() ? <>No active patient matches “{query}”.</> : "No active patients at this clinic."}</li>
            )
          )}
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
                choose(p);
              }}
            >
              <span className="truncate font-medium">{p.name}</span>
              <span className="shrink-0 font-mono text-xs text-muted">{p.mrn}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
