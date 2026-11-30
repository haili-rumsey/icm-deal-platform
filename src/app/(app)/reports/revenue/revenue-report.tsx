"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FileSpreadsheet } from "lucide-react";
import { CommandBar, CommandButton, CommandDivider, RefreshCommand } from "@/components/command-bar";
import { downloadWorkbook, newWorkbook } from "@/components/data-grid-export";
import { BackCommand } from "@/components/record-page";
import { ReportSwitcher } from "@/components/report-switcher";
import { pctChange, type Totals } from "@/domain/revenue-report";
import { formatMoney } from "@/domain/stages";

type Year = {
  q: { quarters: Totals[]; year: Totals };
  metro: { metro: string; quarters: number[]; totals: Totals }[];
  icmIos: { icm: Totals; ios: Totals; total: Totals };
};
type Multi = { id: string; name: string; closeDate: string | null; metros: string[] };

const QUARTERS = ["Q1", "Q2", "Q3", "Q4"];
const money = (v: number) => formatMoney(v) ?? "$0";
const pct = (v: number | null) => (v === null ? "–" : `${v > 0 ? "+" : ""}${(v * 100).toFixed(0)}%`);
const share = (part: number, whole: number) => (whole === 0 ? "–" : `${((part / whole) * 100).toFixed(0)}%`);
const day = (iso: string | null) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}/${y}`;
};

const th = "px-4 py-2 text-right font-semibold whitespace-nowrap";
const td = "px-4 py-2 text-right tabular-nums whitespace-nowrap";

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="m-3 rounded-md border border-border bg-card shadow-sm sm:m-5">
      <div className="px-4 pt-4 sm:px-5">
        <h2 className="font-serif text-base">{title}</h2>
        {note && <p className="text-sm text-muted">{note}</p>}
      </div>
      <div className="mt-3 overflow-x-auto pb-2">{children}</div>
    </section>
  );
}

export function RevenueReport({
  year,
  prior,
  years,
  now,
  before,
  metros,
  multi,
  noCloseDate,
  testDeals,
}: {
  year: number;
  prior: number;
  years: number[];
  now: Year;
  before: Year;
  metros: string[];
  multi: Multi[];
  noCloseDate: number;
  testDeals: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [exporting, setExporting] = useState(false);
  const hasMulti = multi.length > 0;
  const mark = hasMulti ? " †" : "";

  async function exportReport() {
    setExporting(true);
    try {
      const wb = await newWorkbook();
      const ws = wb.addWorksheet("Revenue");
      const head = (cells: (string | number)[]) => {
        const r = ws.addRow(cells);
        r.font = { bold: true, color: { argb: "FFFFFFFF" } };
        r.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF002F6C" } }));
      };
      ws.addRow([`Revenue report — ${year} vs ${prior}`]).font = { bold: true, size: 14, color: { argb: "FF002F6C" } };
      ws.addRow(["Closed deals by calendar quarter (close date)."]);
      for (const [y, d] of [[year, now], [prior, before]] as const) {
        ws.addRow([]);
        ws.addRow([`${y} by quarter`]).font = { bold: true };
        head(["", "Total fees", "Outside fees", "Total # deals", "# ICM deals", "# IOS deals"]);
        [...d.q.quarters.map((t, i) => [QUARTERS[i], t] as const), ["Total", d.q.year] as const].forEach(([l, t]) =>
          ws.addRow([l, t.fee, t.outside, t.count, t.icm, t.ios]),
        );
      }
      ws.addRow([]);
      ws.addRow(["ICM vs IOS Deals"]).font = { bold: true };
      head(["", `${year} deal value`, `${year} fee`, `${prior} deal value`, `${prior} fee`]);
      for (const [l, k] of [["ICM", "icm"], ["IOS Deals", "ios"], ["Total", "total"]] as const)
        ws.addRow([l, now.icmIos[k].value, now.icmIos[k].fee, before.icmIos[k].value, before.icmIos[k].fee]);
      for (const [y, d] of [[year, now], [prior, before]] as const) {
        ws.addRow([]);
        ws.addRow([`${y} deals by quarter and metro${mark}`]).font = { bold: true };
        head(["", ...metros]);
        QUARTERS.forEach((q, i) => ws.addRow([q, ...d.metro.map((m) => m.quarters[i])]));
        ws.addRow(["Total", ...d.metro.map((m) => m.totals.count)]);
      }
      ws.addRow([]);
      ws.addRow([`Fees by metro${mark}`]).font = { bold: true };
      head(["", `${year} fees`, "% of total", `${prior} fees`, "% of total"]);
      metros.forEach((m, i) => ws.addRow([m, now.metro[i].totals.fee, now.metro[i].totals.fee / (now.q.year.fee || 1), before.metro[i].totals.fee, before.metro[i].totals.fee / (before.q.year.fee || 1)]));
      if (hasMulti) {
        ws.addRow([]);
        ws.addRow(["† Counted in more than one metro (deal count and fee appear under each):"]);
        multi.forEach((m) => ws.addRow([`${m.name} (closed ${day(m.closeDate)})`, m.metros.join(", ")]));
      }
      ws.getColumn(1).width = 32;
      for (let i = 2; i <= 8; i++) ws.getColumn(i).width = 16;
      ws.eachRow((r) => r.eachCell((c) => { if (typeof c.value === "number" && Math.abs(c.value) >= 1000) c.numFmt = '"$"#,##0'; }));
      await downloadWorkbook(wb, `Revenue report ${year} vs ${prior}`);
    } finally {
      setExporting(false);
    }
  }

  function quarterRows(d: Year, p: Year) {
    return (
      <>
        {[...d.q.quarters, d.q.year].map((t, i) => {
          const isTotal = i === 4;
          return (
            <tr key={i} className={`border-b border-border ${isTotal ? "border-t-2 border-t-navy bg-navy/5 font-bold" : ""}`}>
              <td className="px-5 py-2 font-semibold">{isTotal ? "Total" : QUARTERS[i]}</td>
              <td className={td}>{money(t.fee)}</td>
              <td className={td}>{money(t.outside)}</td>
              <td className={td}>{t.count}</td>
              <td className={td}>{t.icm}</td>
              <td className={td}>{t.ios}</td>
              <td className={td}>{pct(pctChange(t.fee, (isTotal ? p.q.year : p.q.quarters[i]).fee))}</td>
            </tr>
          );
        })}
      </>
    );
  }
  const qHead = (
    <thead>
      <tr className="border-b border-border">
        <th className="px-5 py-2 text-left font-semibold" />
        {["Total fees", "Outside fees", "Total # deals", "# ICM deals", "# IOS deals", "Fees vs prior year"].map((h) => (
          <th key={h} className={th}>
            {h}
          </th>
        ))}
      </tr>
    </thead>
  );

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

      <div className="m-3 flex flex-col gap-3 rounded-md border border-border bg-card px-4 py-4 shadow-sm sm:m-5 sm:px-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-serif text-lg">Revenue report</h1>
          <p className="text-sm text-muted">
            Closed deals and fees by calendar quarter (close date), {year} against {prior}.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
        <ReportSwitcher />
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
        </div>
      </div>

      {[
        [year, now, before],
        [prior, before, null],
      ].map(([y, d, p]) => (
        <Section key={String(y)} title={`${y} fees and deals by quarter`} note={p ? undefined : "Shown for comparison."}>
          <table className="w-full text-left text-sm">
            {qHead}
            <tbody>{quarterRows(d as Year, (p ?? { q: { quarters: [0, 1, 2, 3].map(() => ({ count: 0, icm: 0, ios: 0, value: 0, fee: 0, outside: 0 })), year: { count: 0, icm: 0, ios: 0, value: 0, fee: 0, outside: 0 } } }) as Year)}</tbody>
          </table>
        </Section>
      ))}

      <Section title="ICM vs IOS Deals" note="IOS desk sales and leases together, shown apart from ICM.">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="px-5 py-2 text-left font-semibold" />
              {[`${year} deal value`, `${year} fee`, "% of fees", `${prior} deal value`, `${prior} fee`, "% of fees"].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {([["ICM", "icm"], ["IOS Deals", "ios"], ["Total", "total"]] as const).map(([label, k]) => (
              <tr key={k} className={`border-b border-border ${k === "total" ? "border-t-2 border-t-navy bg-navy/5 font-bold" : ""}`}>
                <td className="px-5 py-2 font-semibold">{label}</td>
                <td className={td}>{formatMoney(now.icmIos[k].value, true) ?? "$0"}</td>
                <td className={td}>{money(now.icmIos[k].fee)}</td>
                <td className={td}>{share(now.icmIos[k].fee, now.icmIos.total.fee)}</td>
                <td className={td}>{formatMoney(before.icmIos[k].value, true) ?? "$0"}</td>
                <td className={td}>{money(before.icmIos[k].fee)}</td>
                <td className={td}>{share(before.icmIos[k].fee, before.icmIos.total.fee)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {[
        [year, now],
        [prior, before],
      ].map(([y, d]) => (
        <Section key={String(y)} title={`${y} deals by quarter and metro${mark}`}>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-5 py-2 text-left font-semibold" />
                {metros.map((m) => (
                  <th key={m} className={th}>
                    {m}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {QUARTERS.map((q, i) => (
                <tr key={q} className="border-b border-border">
                  <td className="px-5 py-2 font-semibold">{q}</td>
                  {(d as Year).metro.map((m) => (
                    <td key={m.metro} className={td}>
                      {m.quarters[i] || ""}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t-2 border-t-navy bg-navy/5 font-bold">
                <td className="px-5 py-2">Total</td>
                {(d as Year).metro.map((m) => (
                  <td key={m.metro} className={td}>
                    {m.totals.count}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </Section>
      ))}

      <Section title={`Fees by metro${mark}`}>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="px-5 py-2 text-left font-semibold" />
              {[`${year} fees`, "% of total", `${prior} fees`, "% of total", "Change"].map((h, i) => (
                <th key={i} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metros.map((m, i) => (
              <tr key={m} className="border-b border-border">
                <td className="px-5 py-2 font-semibold">{m}</td>
                <td className={td}>{money(now.metro[i].totals.fee)}</td>
                <td className={td}>{share(now.metro[i].totals.fee, now.q.year.fee)}</td>
                <td className={td}>{money(before.metro[i].totals.fee)}</td>
                <td className={td}>{share(before.metro[i].totals.fee, before.q.year.fee)}</td>
                <td className={td}>{pct(pctChange(now.metro[i].totals.fee, before.metro[i].totals.fee))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <div className="mx-5 mb-6 space-y-2 text-xs text-muted">
        {hasMulti && (
          <div>
            <p>
              † Deals with properties in more than one metro are counted in each metro (deal count and fee under each), so the metro tables can add up to more than the
              totals above. Counted twice or more:
            </p>
            <ul className="mt-1 list-disc pl-5">
              {multi.map((m) => (
                <li key={m.id}>
                  {m.name} (closed {day(m.closeDate)}) — {m.metros.join(" and ")}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p>A property&apos;s metro comes from its city on the Geography screen; a city not listed there falls under “Other / not mapped”.</p>
        {noCloseDate > 0 && (
          <p>
            {noCloseDate} closed deal{noCloseDate === 1 ? " has" : "s have"} no close date and {noCloseDate === 1 ? "isn't" : "aren't"} counted in any quarter.
          </p>
        )}
        {testDeals > 0 && (
          <p>
            Includes {testDeals} closed deal{testDeals === 1 ? "" : "s"} named “TEST…”, kept for testing — the numbers above include {testDeals === 1 ? "it" : "them"}.
          </p>
        )}
      </div>
    </>
  );
}
