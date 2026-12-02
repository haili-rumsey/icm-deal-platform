"use client";

import { useState } from "react";
import { Legend, VBars, type Series } from "./charts";

type Measure = "fees" | "deals" | "volume";
const TABS: { key: Measure; label: string; money: boolean }[] = [
  { key: "fees", label: "Fees", money: true },
  { key: "deals", label: "Deals", money: false },
  { key: "volume", label: "Volume", money: true },
];

/**
 * One quarterly chart with Fees / Deals / Volume tabs (Haili 2026-12-02 — replaces the
 * separate "Fees by quarter" and "Deals closed by quarter" panels). Each tab shows the
 * picked year against the compared year, same as before. Opens on Fees; not remembered.
 */
export function QuarterTabs({
  cats,
  legend,
  series,
}: {
  cats: string[];
  legend: { name: string; color: string }[];
  series: Record<Measure, Series[]>;
}) {
  const [tab, setTab] = useState<Measure>("fees");
  const current = TABS.find((t) => t.key === tab)!;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" className="inline-flex overflow-hidden rounded border border-border text-sm">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={tab === t.key ? "bg-navy px-3 py-1 text-white" : "bg-card px-3 py-1 text-muted hover:bg-gray-100"}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Legend items={legend} />
      </div>
      <VBars money={current.money} label={`${current.label} by quarter`} cats={cats} series={series[tab]} />
    </div>
  );
}
