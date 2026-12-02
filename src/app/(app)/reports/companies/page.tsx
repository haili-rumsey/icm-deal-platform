import { RefreshCommand } from "@/components/command-bar";
import { DataGrid } from "@/components/data-grid";
import { formatMoney } from "@/domain/stages";
import { listCompanyActivity, summarize } from "@/server/company-report";
import { myListLayout } from "@/server/list-layouts";
import { COMPANY_REPORT_VIEWS, shortDate } from "../company-views";

/**
 * Company summary (PRD §6 Company report; Haili 2026-12-02): one row per company — what it
 * has bid on, is selling, has sold and bought. Click a company to see its activity.
 * JV partners are each credited in full. Filter by investment strategy with the column filter.
 */
export default async function CompanySummaryPage() {
  const [activity, saved] = await Promise.all([listCompanyActivity(), myListLayout("report-companies")]);
  const rows = summarize(activity);

  return (
    <DataGrid
      commands={<RefreshCommand />}
      views={COMPANY_REPORT_VIEWS("/reports/companies")}
      listKey="report-companies"
      savedColumns={saved}
      defaultSort={{ key: "closedVolume", dir: "desc" }}
      emptyText="No company activity yet."
      columns={[
        { key: "company", label: "Company", kind: "link", hrefKey: "href" },
        { key: "strategies", label: "Investment strategy", multi: true },
        { key: "dealsBidOn", label: "Deals bid on", kind: "number" },
        { key: "sellingNow", label: "Selling now", kind: "number" },
        { key: "sold", label: "Sold", kind: "number" },
        { key: "bought", label: "Bought", kind: "number" },
        { key: "otherClosed", label: "Other closed", kind: "number" },
        { key: "volumeLabel", label: "Closed volume", sortKey: "closedVolume", type: "money" },
        { key: "lastLabel", label: "Last activity", sortKey: "lastActivity", type: "date" },
        { key: "bids", label: "Bids (all rounds)", kind: "number", defaultHidden: true },
        { key: "types", label: "Company type", multi: true, defaultHidden: true },
        { key: "page", label: "Company record", kind: "link", hrefKey: "pageHref", defaultHidden: true },
      ]}
      rows={rows.map((s) => ({
        id: s.companyId,
        company: s.company,
        href: `/reports/companies/activity?company=${s.companyId}`,
        strategies: s.strategies.join(", ") || null,
        types: s.types.join(", ") || null,
        dealsBidOn: s.dealsBidOn,
        bids: s.bids,
        sellingNow: s.sellingNow,
        sold: s.sold,
        bought: s.bought,
        otherClosed: s.otherClosed,
        closedVolume: s.closedVolume,
        volumeLabel: s.closedVolume ? formatMoney(s.closedVolume, true) : null,
        lastActivity: s.lastActivity,
        lastLabel: shortDate(s.lastActivity),
        page: "Open",
        pageHref: `/companies/${s.companyId}`,
      }))}
    />
  );
}
