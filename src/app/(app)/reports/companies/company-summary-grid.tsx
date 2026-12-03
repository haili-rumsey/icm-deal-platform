"use client";

import { useState, type ComponentProps } from "react";
import { DataGrid } from "@/components/data-grid";

export type ProfileLine = { profile: string; deals: number; total: number; average: number | null };

const money = (v: number | null) => {
  if (v === null || v === 0) return "—";
  const a = Math.abs(v);
  if (a >= 1_000_000) return `$${(v / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}M`;
  if (a >= 1_000) return `$${Math.round(v / 1_000)}K`;
  return `$${Math.round(v)}`;
};

/**
 * Company summary with the bidder dropdown (Haili, 2026-12-02): click a company's row to see
 * the deal profiles (opportunity types) it bids on — how many deals, their total and average
 * deal value. Click again (or another row) to close it.
 */
export function CompanySummaryGrid({ profiles, ...grid }: ComponentProps<typeof DataGrid> & { profiles: Record<string, ProfileLine[]> }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <DataGrid
      {...grid}
      onRowClick={(r) => setOpen((cur) => (cur === String(r.id) ? null : String(r.id)))}
      selectedId={open}
      filterBar={
        <p className="text-sm text-muted">
          Click a company&apos;s row to see the deal profiles it bids on. Win rate counts only deals that have been awarded; &ldquo;vs winning&rdquo; compares the
          company&apos;s best offer with the winning offer on those deals.
        </p>
      }
      expandedRow={(r) => {
        if (String(r.id) !== open) return null;
        const lines = profiles[String(r.id)] ?? [];
        if (lines.length === 0) return <p className="text-sm text-muted">No bids recorded for {String(r.company)}.</p>;
        return (
          <div className="max-w-xl">
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">Deals bid on, by deal profile</p>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-muted">
                  <th className="py-1 text-left font-normal">Deal profile</th>
                  <th className="py-1 text-right font-normal">Deals</th>
                  <th className="py-1 text-right font-normal">Total deal value</th>
                  <th className="py-1 text-right font-normal">Average deal value</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.profile} className="border-t border-border">
                    <td className={`py-1 ${l.profile === "Not set" ? "text-muted" : ""}`}>{l.profile}</td>
                    <td className="py-1 text-right tabular-nums">{l.deals}</td>
                    <td className="py-1 text-right tabular-nums">{money(l.total)}</td>
                    <td className="py-1 text-right tabular-nums">{money(l.average)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }}
    />
  );
}
