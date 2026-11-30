import Link from "next/link";
import { RefreshCommand, CommandBar, CommandDivider } from "@/components/command-bar";
import { BackCommand } from "@/components/record-page";
import { byMetro, byQuarter, inYear, metrosIn, multiMetroDeals, pctChange, totalsOf, yearChoices } from "@/domain/revenue-report";
import { formatMoney } from "@/domain/stages";
import { searchParam } from "@/lib/params";
import { closedRevenueDeals } from "@/server/revenue";
import { compactMoney, HBars, IOS, Legend, NOW, Panel, PRIOR, ShareBars, Tile, VBars } from "./charts";
import { YearPicker } from "./year-picker";

const QUARTERS = ["Q1", "Q2", "Q3", "Q4"];
const sign = (v: number | null, prior: number) => (v === null ? null : `${v >= 0 ? "▲ +" : "▼ "}${(v * 100).toFixed(0)}% vs ${prior}`);

/**
 * Dashboard (Haili 2026-11-30): the year's closed business at a glance, with the
 * previous year beside it wherever a comparison helps. Same numbers as the Revenue
 * report (close date, archived deals skipped, a multi-metro deal counts in each metro).
 */
export default async function DashboardPage({ searchParams }: PageProps<"/reports/dashboard">) {
  const sp = await searchParams;
  const { deals, metroOrder } = await closedRevenueDeals();
  const thisYear = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Chicago" })).getFullYear();
  const years = yearChoices(deals, thisYear);
  const asked = Number(searchParam(sp.year));
  const year = years.includes(asked) ? asked : thisYear;
  const prior = year - 1;

  const now = totalsOf(inYear(deals, year));
  const before = totalsOf(inYear(deals, prior));
  const nowIos = totalsOf(inYear(deals, year).filter((d) => d.isIos));
  const beforeIos = totalsOf(inYear(deals, prior).filter((d) => d.isIos));
  const qNow = byQuarter(deals, year).quarters;
  const qBefore = byQuarter(deals, prior).quarters;
  const metros = metrosIn([...inYear(deals, year), ...inYear(deals, prior)], metroOrder);
  const mNow = byMetro(deals, year, metros);
  const mBefore = byMetro(deals, prior, metros);
  // Biggest metros first, by this year's fees then last year's.
  const order = metros
    .map((m, i) => ({ m, i }))
    .sort((a, b) => mNow[b.i].totals.fee + mBefore[b.i].totals.fee - (mNow[a.i].totals.fee + mBefore[a.i].totals.fee))
    .map((x) => x.i);
  const multi = multiMetroDeals(deals, [year, prior]);

  const avg = (t: { fee: number; count: number }) => (t.count ? t.fee / t.count : 0);
  const iosShare = (t: { fee: number }, ios: { fee: number }) => (t.fee ? ios.fee / t.fee : 0);
  const pts = (v: number) => `${(v * 100).toFixed(0)}%`;
  const delta = (a: number, b: number) => sign(pctChange(a, b), prior);
  const seriesNow = { name: String(year), color: NOW };
  const seriesPrior = { name: String(prior), color: PRIOR };

  return (
    <>
      <CommandBar>
        <BackCommand fallbackHref="/deals" />
        <RefreshCommand />
        <CommandDivider />
      </CommandBar>

      <div className="m-3 flex flex-col gap-3 rounded-md border border-border bg-card px-4 py-4 shadow-sm sm:m-5 sm:px-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-serif text-lg">Dashboard</h1>
          <p className="text-sm text-muted">
            Closed business in {year}, with {prior} beside it. Quarters use close date.{" "}
            <Link href={`/reports/revenue?year=${year}`} className="text-blue underline">
              See the numbers behind it
            </Link>
          </p>
        </div>
        <YearPicker year={year} years={years} />
      </div>

      <div className="mx-3 grid grid-cols-2 gap-3 sm:mx-5 lg:grid-cols-3 xl:grid-cols-6">
        <Tile label="Total fees" value={compactMoney(now.fee)} sub={`${prior}: ${compactMoney(before.fee)}`} change={delta(now.fee, before.fee)} />
        <Tile label="Deals closed" value={String(now.count)} sub={`${now.icm} ICM · ${now.ios} IOS`} change={delta(now.count, before.count)} />
        <Tile label="Total deal value" value={formatMoney(now.value, true) ?? "$0"} sub={`${prior}: ${formatMoney(before.value, true) ?? "$0"}`} change={delta(now.value, before.value)} />
        <Tile label="Average fee per deal" value={compactMoney(avg(now))} sub={`${prior}: ${compactMoney(avg(before))}`} change={delta(avg(now), avg(before))} />
        <Tile label="Outside fees" value={compactMoney(now.outside)} sub={`${prior}: ${compactMoney(before.outside)}`} change={delta(now.outside, before.outside)} />
        <Tile
          label="IOS Deals share of fees"
          value={pts(iosShare(now, nowIos))}
          sub={`${prior}: ${pts(iosShare(before, beforeIos))}`}
          change={before.fee ? `${iosShare(now, nowIos) >= iosShare(before, beforeIos) ? "▲ +" : "▼ "}${Math.round((iosShare(now, nowIos) - iosShare(before, beforeIos)) * 100)} pts vs ${prior}` : null}
        />
      </div>

      <div className="m-3 grid gap-3 sm:m-5 sm:gap-5 xl:grid-cols-2">
        <Panel title="Fees by quarter" note={`${year} against ${prior}.`}>
          <Legend items={[seriesNow, seriesPrior]} />
          <VBars money label={`Fees by quarter, ${year} against ${prior}`} cats={QUARTERS} series={[{ ...seriesNow, values: qNow.map((t) => t.fee) }, { ...seriesPrior, values: qBefore.map((t) => t.fee) }]} />
        </Panel>
        <Panel title="Deals closed by quarter" note={`${year} against ${prior}.`}>
          <Legend items={[seriesNow, seriesPrior]} />
          <VBars money={false} label={`Deals closed by quarter, ${year} against ${prior}`} cats={QUARTERS} series={[{ ...seriesNow, values: qNow.map((t) => t.count) }, { ...seriesPrior, values: qBefore.map((t) => t.count) }]} />
        </Panel>
        <Panel title="ICM vs IOS Deals" note="Share of each year's fees. IOS desk sales and leases together.">
          <Legend items={[{ name: "ICM", color: NOW }, { name: "IOS Deals", color: IOS }]} />
          <ShareBars
            label="Fees split between ICM and IOS Deals"
            rows={[
              { year: String(year), icm: now.fee - nowIos.fee, ios: nowIos.fee },
              { year: String(prior), icm: before.fee - beforeIos.fee, ios: beforeIos.fee },
            ]}
          />
        </Panel>
        <Panel title={`Deals closed by metro${multi.length ? " †" : ""}`} note={`${year} against ${prior}.`}>
          <Legend items={[seriesNow, seriesPrior]} />
          <HBars money={false} label="Deals closed by metro" cats={order.map((i) => metros[i])} series={[{ ...seriesNow, values: order.map((i) => mNow[i].totals.count) }, { ...seriesPrior, values: order.map((i) => mBefore[i].totals.count) }]} />
        </Panel>
        <div className="xl:col-span-2">
          <Panel title={`Fees by metro${multi.length ? " †" : ""}`} note={`${year} against ${prior}.`}>
            <Legend items={[seriesNow, seriesPrior]} />
            <HBars money label="Fees by metro" cats={order.map((i) => metros[i])} series={[{ ...seriesNow, values: order.map((i) => mNow[i].totals.fee) }, { ...seriesPrior, values: order.map((i) => mBefore[i].totals.fee) }]} />
          </Panel>
        </div>
      </div>

      <div className="mx-5 mb-6 space-y-1 text-xs text-muted">
        {multi.length > 0 && (
          <p>
            † A deal with properties in more than one metro counts in each metro, so metro charts can add up to more than the totals ({multi.length} such deal{multi.length === 1 ? "" : "s"} in {prior}–{year};
            names are on the Revenue report). A property&apos;s metro comes from its city on the Geography screen; unlisted cities show as “Other / not mapped”.
          </p>
        )}
        <p>Hover a bar to see the exact figure. The year can be changed above; the current year is still in progress.</p>
      </div>
    </>
  );
}
