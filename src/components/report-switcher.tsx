"use client";

import { usePathname, useRouter } from "next/navigation";

/** The three revenue reports, switched from a dropdown at the top of each (Haili, 2026-11-30). */
const REPORTS = [
  { href: "/reports/revenue", label: "Quarterly revenue & year over year" },
  { href: "/reports/opportunity", label: "Opportunity" },
  { href: "/reports/fees", label: "Fee summary" },
];

export function ReportSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const current = REPORTS.find((r) => pathname.startsWith(r.href))?.href ?? REPORTS[0].href;
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-xs text-muted">Report</span>
      <select value={current} onChange={(e) => router.push(e.target.value)} className="rounded border border-border bg-card px-2 py-1.5 font-semibold">
        {REPORTS.map((r) => (
          <option key={r.href} value={r.href}>
            {r.label}
          </option>
        ))}
      </select>
    </label>
  );
}
