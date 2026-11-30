import { inYear, multiMetroDeals, yearChoices, byQuarter, byMetro, metrosIn, totalsOf } from "@/domain/revenue-report";
import { searchParam } from "@/lib/params";
import { closedRevenueDeals } from "@/server/revenue";
import { RevenueReport } from "./revenue-report";

/**
 * Revenue report (PRD §6, Quarterly revenue + Year over year): one year against the
 * year before, by calendar quarter, ICM vs IOS, and by metro. Quarters use close date.
 */
export default async function RevenueReportPage({ searchParams }: PageProps<"/reports/revenue">) {
  const sp = await searchParams;
  const { deals, metroOrder, noCloseDate } = await closedRevenueDeals();
  const thisYear = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Chicago" })).getFullYear();
  const years = yearChoices(deals, thisYear);
  const asked = Number(searchParam(sp.year));
  const year = years.includes(asked) ? asked : thisYear;
  const prior = year - 1;

  const metros = metrosIn([...inYear(deals, year), ...inYear(deals, prior)], metroOrder);
  return (
    <RevenueReport
      year={year}
      prior={prior}
      years={years}
      now={{ q: byQuarter(deals, year), metro: byMetro(deals, year, metros), icmIos: split(deals, year) }}
      before={{ q: byQuarter(deals, prior), metro: byMetro(deals, prior, metros), icmIos: split(deals, prior) }}
      metros={metros}
      multi={multiMetroDeals(deals, [year, prior])}
      noCloseDate={noCloseDate}
      testDeals={deals.filter((d) => /^test/i.test(d.name) && [year, prior].includes(Number(d.closeDate?.slice(0, 4)))).length}
    />
  );
}

function split(deals: Parameters<typeof inYear>[0], year: number) {
  const ds = inYear(deals, year);
  return { icm: totalsOf(ds.filter((d) => !d.isIos)), ios: totalsOf(ds.filter((d) => d.isIos)), total: totalsOf(ds) };
}
