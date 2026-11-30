"use client";

import { usePathname, useRouter } from "next/navigation";

export function YearPicker({ year, years }: { year: number; years: number[] }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-xs text-muted">Year</span>
      <select value={year} onChange={(e) => router.push(`${pathname}?year=${e.target.value}`)} className="rounded border border-border bg-card px-2 py-1.5">
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </label>
  );
}
