import Link from "next/link";
import { RefreshCommand } from "@/components/command-bar";
import { DataGrid } from "@/components/data-grid";
import { formatMoney } from "@/domain/stages";
import { searchParam } from "@/lib/params";
import { listCompanyActivity } from "@/server/company-report";
import { myListLayout } from "@/server/list-layouts";
import { COMPANY_REPORT_VIEWS, shortDate } from "../../company-views";

/**
 * Company activity (PRD §6 Company report; Haili 2026-12-02): one row per company per deal
 * it is on — as Seller / Buyer (or Sponsor, Lender… by deal type) or as a Bidder, one row per
 * bid. Opened from the summary with ?company=<id> to show a single company.
 */
export default async function CompanyActivityPage({ searchParams }: PageProps<"/reports/companies/activity">) {
  const sp = await searchParams;
  const companyId = searchParam(sp.company);
  const uuid = companyId && /^[0-9a-f-]{36}$/i.test(companyId) ? companyId : undefined;
  // ?year= (from the Dashboard's Top buyers / sellers): only activity dated that year — deals
  // closed in it and bids made in it. Active deals (no close date) are left out while it's on.
  const yearRaw = Number(searchParam(sp.year));
  const year = Number.isInteger(yearRaw) && yearRaw > 1900 ? yearRaw : null;
  const [all, saved] = await Promise.all([listCompanyActivity(uuid), myListLayout("report-company-activity")]);
  const rows = year ? all.filter((r) => r.date?.startsWith(`${year}-`)) : all;
  const name = uuid ? (all[0]?.company.replace(/ \(.*\)$/, "") ?? "this company") : null;

  return (
    <DataGrid
      commands={<RefreshCommand />}
      views={COMPANY_REPORT_VIEWS("/reports/companies/activity")}
      listKey="report-company-activity"
      savedColumns={saved}
      defaultSort={{ key: "date", dir: "desc" }}
      emptyText={uuid ? "This company has no deals or bids yet." : "No company activity yet."}
      filterBar={
        uuid || year ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              Showing {uuid ? <strong>{name}</strong> : "all companies"}
              {year ? (
                <>
                  {" "}— activity dated <strong>{year}</strong> only
                </>
              ) : (
                " only"
              )}
              .
            </span>
            {year && (
              <Link href={uuid ? `/reports/companies/activity?company=${uuid}` : "/reports/companies/activity"} className="text-blue underline">
                Show all years
              </Link>
            )}
            {uuid && (
              <Link href={`/companies/${uuid}`} className="text-blue underline">
                Open the company
              </Link>
            )}
            {uuid && (
              <Link href={year ? `/reports/companies/activity?year=${year}` : "/reports/companies/activity"} className="text-blue underline">
                Show all companies
              </Link>
            )}
          </div>
        ) : undefined
      }
      columns={[
        { key: "company", label: "Company", kind: "link", hrefKey: "companyHref" },
        { key: "role", label: "Role" },
        { key: "status", label: "Status" },
        { key: "deal", label: "Deal", kind: "link", hrefKey: "dealHref" },
        { key: "dealType", label: "Deal type" },
        { key: "stage", label: "Deal stage" },
        { key: "dateLabel", label: "Date", sortKey: "date", type: "date" },
        { key: "amountLabel", label: "Amount", sortKey: "amount", type: "money" },
        { key: "cities", label: "City", multi: true },
        { key: "submarkets", label: "Submarket", multi: true },
        { key: "strategies", label: "Investment strategy", multi: true },
        { key: "contact", label: "Contact", defaultHidden: true },
        { key: "types", label: "Company type", multi: true, defaultHidden: true },
        { key: "ios", label: "IOS Deal", defaultHidden: true },
      ]}
      rows={rows.map((r) => ({
        id: r.id,
        company: r.company,
        companyHref: `/reports/companies/activity?company=${r.companyId}`,
        role: r.role,
        status: r.status,
        deal: r.dealName,
        dealHref: `/deals/${r.dealId}`,
        dealType: r.dealType,
        stage: r.stage,
        date: r.date,
        dateLabel: shortDate(r.date),
        // A $0 amount shows as blank (Haili, 2026-12-02).
        amount: r.amount || null,
        amountLabel: r.amount ? formatMoney(r.amount, true) : null,
        cities: r.cities,
        submarkets: r.submarkets,
        strategies: r.strategies.join(", ") || null,
        contact: r.contact,
        types: r.types.join(", ") || null,
        ios: r.isIos ? "Yes" : null,
      }))}
    />
  );
}
