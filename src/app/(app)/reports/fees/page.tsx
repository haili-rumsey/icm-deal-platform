import { parsePeriod, periodChoices } from "@/domain/opportunity-report";
import { formatMoney } from "@/domain/stages";
import { searchParam } from "@/lib/params";
import { closedFeeDeals } from "@/server/fees";
import { myListLayout } from "@/server/list-layouts";
import { FeeReport } from "./fee-report";

const day = (iso: string | null) => {
  if (!iso) return null;
  const [y, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}/${y}`;
};

/**
 * Fee summary (PRD §6): total commission, outside commission and in-house gross for
 * closed deals in a calendar period (close date), broken down by month or quarter.
 */
export default async function FeeReportPage({ searchParams }: PageProps<"/reports/fees">) {
  const sp = await searchParams;
  const [all, saved] = await Promise.all([closedFeeDeals(), myListLayout("report-fees")]);
  const earliest = all.reduce<string | null>((m, x) => (x.deal.closeDate && (!m || x.deal.closeDate < m) ? x.deal.closeDate : m), null);
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Chicago" }));
  const choices = periodChoices(earliest, today);
  const period = parsePeriod(searchParam(sp.period)) ?? choices.current;

  const inPeriod = all.filter((x) => x.deal.closeDate && x.deal.closeDate >= period.from && x.deal.closeDate <= period.to);
  const noCloseDate = all.filter((x) => !x.deal.closeDate).length;

  return (
    <FeeReport
      period={period}
      choices={choices}
      noCloseDate={noCloseDate}
      savedColumns={saved}
      deals={inPeriod.map((x) => ({ id: x.deal.id, isIos: x.deal.isIos, closeDate: x.deal.closeDate, fee: x.fee, outside: x.outside, inHouse: x.inHouse }))}
      dealRows={inPeriod.map((x) => ({
        id: x.deal.id,
        href: `/deals/${x.deal.id}`,
        name: x.deal.dealName,
        closeDate: x.deal.closeDate,
        closeLabel: day(x.deal.closeDate),
        type: x.deal.dealType,
        ios: x.deal.isIos ? "Yes" : null,
        fee: x.fee,
        feeLabel: formatMoney(x.fee),
        outside: x.outside,
        outsideLabel: formatMoney(x.outside ?? 0),
        outsideNote: x.outsideNote,
        inHouse: x.inHouse,
        inHouseLabel: formatMoney(x.inHouse),
        leadBrokers: x.deal.leadBrokers,
        cities: x.deal.cities,
        reappsId: x.deal.reappsId,
      }))}
    />
  );
}
