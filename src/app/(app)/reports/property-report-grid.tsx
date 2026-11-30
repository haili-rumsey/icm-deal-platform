"use client";

import { useMemo, useState, type ComponentProps } from "react";
import { DataGrid, type Row } from "@/components/data-grid";
import { CheckboxDropdown } from "@/components/checkbox-dropdown";

/**
 * The Property reports' search bar (Haili, 2026-11-30): pick submarkets and an SF size
 * range first, then work the narrowed list with Quick find and the column filters.
 * Rows need `submarket` (text, "Not set" when blank) and `sf` (number or null).
 */
const PRESETS: { label: string; min: number | null; max: number | null }[] = [
  { label: "Under 50K", min: null, max: 49_999 },
  { label: "50–100K", min: 50_000, max: 100_000 },
  { label: "100–250K", min: 100_000, max: 250_000 },
  { label: "250K+", min: 250_000, max: null },
];

const toNum = (s: string) => {
  const n = Number(s.replace(/[, ]/g, ""));
  return s.trim() === "" || Number.isNaN(n) ? null : n;
};

export function PropertyReportGrid({ rows, ...grid }: ComponentProps<typeof DataGrid>) {
  const [subs, setSubs] = useState<string[]>([]);
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");

  const options = useMemo(() => {
    const names = [...new Set(rows.map((r) => String(r.submarket ?? "Not set")))];
    names.sort((a, b) => (a === "Not set" ? 1 : b === "Not set" ? -1 : a.localeCompare(b)));
    return names.map((n) => ({ id: n, name: n }));
  }, [rows]);

  const lo = toNum(min);
  const hi = toNum(max);
  const narrowed = subs.length > 0 || lo !== null || hi !== null;
  const filtered = useMemo(
    () =>
      rows.filter((r: Row) => {
        if (subs.length && !subs.includes(String(r.submarket ?? "Not set"))) return false;
        if (lo !== null || hi !== null) {
          const sf = typeof r.sf === "number" ? r.sf : null;
          if (sf === null) return false; // no SF recorded can't be placed in a size range
          if (lo !== null && sf < lo) return false;
          if (hi !== null && sf > hi) return false;
        }
        return true;
      }),
    [rows, subs, lo, hi],
  );
  const noSf = narrowed && (lo !== null || hi !== null) ? rows.filter((r) => typeof r.sf !== "number").length : 0;
  const box = "w-28 rounded border border-border bg-card px-2 py-1.5 text-sm tabular-nums";

  const filterBar = (
    <div className="mx-3 mt-3 rounded-md border border-border bg-card px-4 py-3 shadow-sm sm:mx-5 sm:mt-5">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3 text-sm">
        <div className="w-64 max-w-full">
          <span className="mb-1 block text-xs text-muted">Submarkets</span>
          <CheckboxDropdown name="submarkets" options={options} value={subs} onChange={setSubs} placeholder="All submarkets" />
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Min SF</span>
          <input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} placeholder="Any" className={box} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Max SF</span>
          <input inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} placeholder="Any" className={box} />
        </label>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => {
            const on = lo === p.min && hi === p.max;
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setMin(on || p.min === null ? "" : String(p.min));
                  setMax(on || p.max === null ? "" : String(p.max));
                }}
                className={`rounded-full border px-3 py-1 text-xs ${on ? "border-navy bg-navy text-white" : "border-border hover:bg-hover"}`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        {narrowed && (
          <button
            type="button"
            onClick={() => {
              setSubs([]);
              setMin("");
              setMax("");
            }}
            className="pb-1.5 text-sm font-semibold text-link hover:underline"
          >
            Clear
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">
        {narrowed ? `Showing ${filtered.length} of ${rows.length} rows.` : "Pick submarkets and a size range to narrow the report, then use Quick find and the column filters below."}
        {noSf > 0 && ` ${noSf} row${noSf === 1 ? " has" : "s have"} no SF recorded and ${noSf === 1 ? "is" : "are"} left out while a size is set.`}
      </p>
    </div>
  );

  return <DataGrid {...grid} rows={filtered} filterBar={filterBar} />;
}
