import Link from "next/link";
import { RefreshCommand, CommandBar, CommandDivider } from "@/components/command-bar";
import { BackCommand } from "@/components/record-page";
import { byMetro, byQuarter, inYear, metrosIn, multiMetroDeals, pctChange, totalsOf, yearChoices } from "@/domain/revenue-report";
import { formatMoney } from "@/domain/stages";
import { searchParam } from "@/lib/params";
import { closedRevenueDeals } from "@/server/revenue";
import { ACTIVE_STAGES, FEE_STAGES } from "@/domain/stages";
import { PARKED_STAGES, stageSnapshot } from "@/server/stage-snapshot";
import { topCounterparties } from "@/server/company-report";
import { compactMoney, FeeDonut, IOS, Legend, MetroPies, metroColor, NOW, Panel, PRIOR, SharePies, StageBars, Tile, TopList } from "./charts";
import { QuarterTabs } from "./quarter-tabs";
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

  // Stage chart: always the current year, whatever the picker says (Haili 2026-12-02).
  // Top buyers / sellers follow the picked year.
  const [snap, top] = await Promise.all([stageSnapshot(thisYear), topCounterparties(year)]);
  const CLOSED_COLOR = "#2E8B7A";
  const stageBars = [
    ...ACTIVE_STAGES.map((s) => ({ name: s, value: snap[s].count, dollars: snap[s].value, color: NOW, group: "active" })),
    { name: "Closed", value: snap.Closed.count, dollars: snap.Closed.value, color: CLOSED_COLOR, group: "outcome" },
    ...PARKED_STAGES.map((s) => ({ name: s, value: snap[s].count, dollars: snap[s].value, color: PRIOR, group: "outcome" })),
  ];
  // Expected fees: active stages from Engaged on (where the Pipeline report shows fees), Haili 2026-12-02.
  const feeStages = FEE_STAGES.filter((s) => s !== "Closed");
  const feeBars = feeStages.map((s) => ({ name: s, fee: snap[s].fee, deals: snap[s].withFee, total: snap[s].count }));
  // Tiles always compare with the previous year; the charts below compare with `cmp`
  // (any other year) or show the year alone when it's null (Haili, 2026-11-30).
  const cRaw = searchParam(sp.compare);
  const cmp: number | null = cRaw === undefined ? prior : cRaw !== "none" && Number.isInteger(Number(cRaw)) && Number(cRaw) !== year ? Number(cRaw) : null;
  const cmpDeals = cmp === null ? [] : inYear(deals, cmp);
  const cmpTotals = totalsOf(cmpDeals);
  const cmpIos = totalsOf(cmpDeals.filter((d) => d.isIos));
  const qNow = byQuarter(deals, year).quarters;
  const qCmp = cmp === null ? null : byQuarter(deals, cmp).quarters;
  const metros = metrosIn([...inYear(deals, year), ...cmpDeals], metroOrder);
  const mNow = byMetro(deals, year, metros);
  const mCmp = cmp === null ? null : byMetro(deals, cmp, metros);
  // Biggest metros first, by this year's fees then the compared year's.
  const order = metros
    .map((m, i) => ({ m, i }))
    .sort((a, b) => mNow[b.i].totals.fee + (mCmp?.[b.i].totals.fee ?? 0) - (mNow[a.i].totals.fee + (mCmp?.[a.i].totals.fee ?? 0)))
    .map((x) => x.i);
  const pieData = (a: (i: number) => number, b: ((i: number) => number) | null) =>
    [{ year: String(year), f: a }, ...(cmp !== null && b ? [{ year: String(cmp), f: b }] : [])].map(({ year: y, f }) => ({
      year: y,
      items: order.map((i, rank) => ({ name: metros[i], value: f(i), color: metroColor(rank) })),
    }));
  const multi = multiMetroDeals(deals, cmp === null ? [year] : [year, cmp]);
  const before = totalsOf(inYear(deals, prior));
  const beforeIos = totalsOf(inYear(deals, prior).filter((d) => d.isIos));
  const now = totalsOf(inYear(deals, year));
  const nowIos = totalsOf(inYear(deals, year).filter((d) => d.isIos));

  const avg = (t: { fee: number; count: number }) => (t.count ? t.fee / t.count : 0);
  const iosShare = (t: { fee: number }, ios: { fee: number }) => (t.fee ? ios.fee / t.fee : 0);
  const pts = (v: number) => `${(v * 100).toFixed(0)}%`;
  const delta = (a: number, b: number) => sign(pctChange(a, b), prior);
  const withCmp = <T,>(first: T, second: T | null) => (cmp !== null && second !== null ? [first, second] : [first]);
  const seriesNow = { name: String(year), color: NOW };
  const seriesCmp = { name: String(cmp), color: PRIOR };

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
            Closed business in {year}. The tiles compare with {prior}; the charts show {cmp === null ? `${year} alone` : `${year} and ${cmp}`}. Quarters use close date.{" "}
            <Link href={`/reports/revenue?year=${year}`} className="text-blue underline">
              See the numbers behind it
            </Link>
          </p>
        </div>
        <YearPicker year={year} years={years} compare={cmp} />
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
        <Panel
          title={`Deals by stage, ${thisYear}`}
          note={`Active deals by current stage, deals closed in ${thisYear}, and deals moved to Track, Dead or Lost in ${thisYear} (still there today). Each bar shows # of deals · total deal value (the stage's price, as on the Pipeline report; deals with no price add $0). Always the current year.`}
        >
          <Legend items={[{ name: "Active now", color: NOW }, { name: `Closed ${thisYear}`, color: CLOSED_COLOR }, { name: `Moved this year`, color: PRIOR }]} />
          <StageBars label={`Deals by stage, ${thisYear}`} bars={stageBars} />
        </Panel>
        <Panel
          title="Expected fees in the pipeline"
          note="Fees on active deals from Engaged on (where the Pipeline report shows fees). Hover a slice to see how many of the stage's deals have a fee entered. Right now, not tied to a year."
        >
          <FeeDonut label="Expected fees by stage" bars={feeBars} />
        </Panel>
        <Panel title="Closed business by quarter" note={`${cmp === null ? `${year} only.` : `${year} against ${cmp}.`} Volume is total deal value.`}>
          <QuarterTabs
            cats={QUARTERS}
            legend={withCmp(seriesNow, cmp === null ? null : seriesCmp)}
            series={{
              fees: withCmp({ ...seriesNow, values: qNow.map((t) => t.fee) }, qCmp && { ...seriesCmp, values: qCmp.map((t) => t.fee) }),
              deals: withCmp({ ...seriesNow, values: qNow.map((t) => t.count) }, qCmp && { ...seriesCmp, values: qCmp.map((t) => t.count) }),
              volume: withCmp({ ...seriesNow, values: qNow.map((t) => t.value) }, qCmp && { ...seriesCmp, values: qCmp.map((t) => t.value) }),
            }}
          />
        </Panel>
        <Panel title="ICM vs IOS Deals" note="Each year's fees split between ICM and the IOS desk (sales and leases together).">
          <Legend items={[{ name: "ICM", color: NOW }, { name: "IOS Deals", color: IOS }]} />
          <SharePies
            label="Fees split between ICM and IOS Deals"
            rows={[
              { year: String(year), icm: now.fee - nowIos.fee, ios: nowIos.fee },
              ...(cmp === null ? [] : [{ year: String(cmp), icm: cmpTotals.fee - cmpIos.fee, ios: cmpIos.fee }]),
            ]}
          />
        </Panel>
        <Panel title={`Deals closed by metro${multi.length ? " †" : ""}`} note="Share of each year's deals by metro.">
          <MetroPies money={false} label="Deals closed by metro" pies={pieData((i) => mNow[i].totals.count, mCmp && ((i) => mCmp[i].totals.count))} />
        </Panel>
        <Panel title={`Fees by metro${multi.length ? " †" : ""}`} note="Share of each year's fees by metro.">
          <MetroPies money label="Fees by metro" pies={pieData((i) => mNow[i].totals.fee, mCmp && ((i) => mCmp[i].totals.fee))} />
        </Panel>
        <Panel title={`Top buyers, ${year}`} note={`Closed sales in ${year}, by volume bought. JV partners each get full credit. Click a company for its activity.`}>
          <TopList year={year} items={top.buyers} color={NOW} empty={`No closed sales with a buyer in ${year}.`} />
        </Panel>
        <Panel title={`Top sellers, ${year}`} note={`Closed sales in ${year}, by volume sold. JV partners each get full credit. Click a company for its activity.`}>
          <TopList year={year} items={top.sellers} color="#4F7FBA" empty={`No closed sales with a seller in ${year}.`} />
        </Panel>
      </div>

      <div className="mx-5 mb-6 space-y-1 text-xs text-muted">
        {multi.length > 0 && (
          <p>
            † A deal with properties in more than one metro counts in each metro, so metro charts can add up to more than the totals ({multi.length} such deal{multi.length === 1 ? "" : "s"} in the years shown;
            names are on the Revenue report). A property&apos;s metro comes from its city on the Geography screen; unlisted cities show as “Other / not mapped”.
          </p>
        )}
        <p>Hover a bar to see the exact figure. The year can be changed above; the current year is still in progress.</p>
      </div>
    </>
  );
}
