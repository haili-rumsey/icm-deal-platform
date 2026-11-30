"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FileSpreadsheet } from "lucide-react";
import type { ListLayout } from "@/server/list-layouts";
import { CommandBar, CommandButton, CommandDivider, RefreshCommand } from "@/components/command-bar";
import { DataGrid, type Column, type Row } from "@/components/data-grid";
import { addListSheet, downloadWorkbook, newWorkbook } from "@/components/data-grid-export";
import { BackCommand } from "@/components/record-page";
import { ReportSwitcher } from "@/components/report-switcher";
import { feeBuckets, feeTotals, type FeeDeal, type FeeTotals } from "@/domain/fee-report";
import type { Period } from "@/domain/opportunity-report";
import { formatMoney } from "@/domain/stages";

const DEAL_COLUMNS: Column[] = [
  { key: "name", label: "Deal", kind: "link", hrefKey: "href" },
  { key: "closeLabel", label: "Close date", sortKey: "closeDate", type: "date" },
  { key: "type", label: "Type" },
  { key: "ios", label: "IOS Deal" },
  { key: "feeLabel", label: "Total commission", sortKey: "fee", type: "money" },
  { key: "outsideLabel", label: "Outside commission", sortKey: "outside", type: "money" },
  { key: "outsideNote", label: "Outside commission paid to" },
  { key: "inHouseLabel", label: "In-house gross", sortKey: "inHouse", type: "money" },
  { key: "leadBrokers", label: "Lead broker", multi: true, defaultHidden: true },
  { key: "cities", label: "City", multi: true, defaultHidden: true },
  { key: "reappsId", label: "REApps ID", defaultHidden: true },
];

const money = (v: number) => formatMoney(v) ?? "$0";
const th = "px-4 py-2 text-right font-semibold whitespace-nowrap";
const td = "px-4 py-2.5 text-right tabular-nums whitespace-nowrap";

export function FeeReport({
  period,
  choices,
  noCloseDate,
  deals,
  dealRows,
  savedColumns,
}: {
  period: Period;
  choices: { current: Period; quarters: Period[]; years: Period[] };
  noCloseDate: number;
  deals: FeeDeal[];
  dealRows: Row[];
  savedColumns: ListLayout | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [exporting, setExporting] = useState(false);
  const isCustom = !choices.quarters.some((q) => q.key === period.key) && !choices.years.some((y) => y.key === period.key);
  const [custom, setCustom] = useState(isCustom ? { from: period.from, to: period.to } : null);

  const buckets = feeBuckets(deals, period);
  const icm = feeTotals(deals.filter((d) => !d.isIos));
  const ios = feeTotals(deals.filter((d) => d.isIos));
  const total = feeTotals(deals);
  const lines: { label: string; t: FeeTotals; style?: "sub" | "total" }[] = [
    ...buckets.map((b) => ({ label: b.label, t: b.totals })),
    { label: "Total", t: total, style: "total" },
    { label: "ICM", t: icm, style: "sub" },
    { label: "IOS Deals", t: ios, style: "sub" },
  ];
  const heads = ["# deals", "Total commission", "Outside commission", "In-house gross"];

  async function exportReport() {
    setExporting(true);
    try {
      const wb = await newWorkbook();
      const ws = wb.addWorksheet("Summary");
      ws.addRow([`Fee summary — ${period.label}`]).font = { bold: true, size: 14, color: { argb: "FF002F6C" } };
      ws.addRow([`Closed deals, close dates ${period.from} to ${period.to}`]);
      ws.addRow([]);
      const head = ws.addRow(["", ...heads]);
      head.eachCell((c) => {
        c.font = { bold: true, color: { argb: "FFFFFFFF" } };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF002F6C" } };
      });
      for (const l of lines) {
        const r = ws.addRow([l.label, l.t.count, l.t.fee, l.t.outside, l.t.inHouse]);
        if (l.style) r.font = { bold: true };
      }
      ws.getColumn(1).width = 22;
      ws.getColumn(2).numFmt = "#,##0";
      for (const i of [3, 4, 5]) ws.getColumn(i).numFmt = '"$"#,##0';
      for (const i of [2, 3, 4, 5]) ws.getColumn(i).width = 20;
      addListSheet(wb, "Deals", { shown: DEAL_COLUMNS.filter((c) => !c.defaultHidden), all: DEAL_COLUMNS, rows: dealRows });
      await downloadWorkbook(wb, `Fee summary ${period.label.replace(/\//g, "-")}`);
    } finally {
      setExporting(false);
    }
  }

  function go(key: string) {
    router.push(`${pathname}?period=${encodeURIComponent(key)}`);
  }

  return (
    <>
      <CommandBar>
        <BackCommand fallbackHref="/deals" />
        <RefreshCommand />
        <CommandDivider />
        <CommandButton icon={FileSpreadsheet} onClick={exportReport} disabled={exporting}>
          {exporting ? "Exporting…" : "Export to Excel"}
        </CommandButton>
      </CommandBar>

      <div className="m-3 rounded-md border border-border bg-card shadow-sm sm:m-5">
        <div className="flex flex-col gap-3 px-4 pt-4 sm:px-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-serif text-lg">Fee summary</h1>
            <p className="text-sm text-muted">Commission on deals closed in {period.label}: total, outside and in-house gross.</p>
          </div>
          <div className="flex flex-wrap items-end gap-3 text-sm">
            <ReportSwitcher />
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted">Period</span>
              <select
                value={custom ? "custom" : period.key}
                onChange={(e) => {
                  if (e.target.value === "custom") return setCustom({ from: period.from, to: period.to });
                  setCustom(null);
                  go(e.target.value);
                }}
                className="rounded border border-border bg-card px-2 py-1.5"
              >
                <optgroup label="Quarters">
                  {choices.quarters.map((q) => (
                    <option key={q.key} value={q.key}>
                      {q.label}
                      {q.key === choices.current.key ? " (this quarter)" : ""}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Years">
                  {choices.years.map((y) => (
                    <option key={y.key} value={y.key}>
                      {y.label}
                    </option>
                  ))}
                </optgroup>
                <option value="custom">Custom dates…</option>
              </select>
            </label>
            {custom && (
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (custom.from && custom.to) go(`${custom.from}_${custom.to}`);
                }}
              >
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-muted">From</span>
                  <input type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} className="rounded border border-border px-2 py-1" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-muted">To</span>
                  <input type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} className="rounded border border-border px-2 py-1" />
                </label>
                <button type="submit" disabled={!custom.from || !custom.to || custom.from > custom.to} className="rounded bg-navy px-3 py-1.5 text-white disabled:opacity-50">
                  Show
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-5 py-2 font-semibold" />
                {heads.map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr
                  key={l.label}
                  className={`border-b border-border ${
                    l.style === "total" ? "border-t-2 border-t-navy bg-navy/5 font-bold" : l.style === "sub" ? "bg-background font-semibold italic" : ""
                  }`}
                >
                  <td className="px-5 py-2.5 font-semibold">{l.label}</td>
                  <td className={td}>{l.t.count}</td>
                  <td className={td}>{money(l.t.fee)}</td>
                  <td className={td}>{money(l.t.outside)}</td>
                  <td className={td}>{money(l.t.inHouse)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {total.count === 0 && <p className="px-5 py-6 text-center text-sm text-muted">No deals closed in {period.label}.</p>}
        </div>
        <p className="px-5 py-3 text-xs text-muted">
          Outside commission is blank-as-$0 where none was entered. In-house gross is as saved on each deal.
          {noCloseDate > 0 && ` ${noCloseDate} closed deal${noCloseDate === 1 ? " has" : "s have"} no close date and ${noCloseDate === 1 ? "isn't" : "aren't"} counted in any period.`}
        </p>
      </div>

      {dealRows.length > 0 && (
        <DataGrid
          key={period.key}
          embedded
          views={[{ label: `Deals closed in ${period.label}`, href: "#", active: true }]}
          listKey="report-fees"
          savedColumns={savedColumns}
          defaultSort={{ key: "closeDate", dir: "desc" }}
          columns={DEAL_COLUMNS}
          rows={dealRows}
        />
      )}
    </>
  );
}
