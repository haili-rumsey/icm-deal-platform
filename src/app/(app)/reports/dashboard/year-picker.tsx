"use client";

import { usePathname, useRouter } from "next/navigation";

/**
 * Year for the whole page, plus what the charts compare it with: nothing (the year
 * alone) or any other year. The top tiles always compare with the previous year.
 */
export function YearPicker({ year, years, compare }: { year: number; years: number[]; compare: number | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const go = (y: number, c: number | null) => router.push(`${pathname}?year=${y}&compare=${c === null || c === y ? "none" : c}`);
  const sel = "rounded border border-border bg-card px-2 py-1.5";
  return (
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Year</span>
        <select value={year} onChange={(e) => go(Number(e.target.value), compare)} className={sel}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Charts below</span>
        <select value={compare ?? "none"} onChange={(e) => go(year, e.target.value === "none" ? null : Number(e.target.value))} className={sel}>
          <option value="none">Show {year} only</option>
          {years
            .filter((y) => y !== year)
            .map((y) => (
              <option key={y} value={y}>
                Compare with {y}
              </option>
            ))}
          {!years.includes(year - 1) && <option value={year - 1}>Compare with {year - 1}</option>}
        </select>
      </label>
    </div>
  );
}
