import { PropertyReportGrid } from "../property-report-grid";
import { RefreshCommand } from "@/components/command-bar";
import { formatMoney, formatPsf, pricePerSf } from "@/domain/stages";
import { myListLayout } from "@/server/list-layouts";
import { PROPERTY_REPORT_VIEWS } from "../property-views";
import { listSoldProperties } from "@/server/sold-properties";

const day = (iso: string | null) => {
  if (!iso) return null;
  const [y, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}/${y}`;
};

/**
 * Submarket report (PRD §6): everything sold, one row per property, filterable by
 * state, city or submarket (Excel-style filters on those columns). Submarket is only
 * filled in where someone has set it on the property — imported deals mostly haven't.
 */
export default async function SubmarketReportPage() {
  const [rows, saved] = await Promise.all([listSoldProperties(), myListLayout("report-submarket")]);

  return (
    <PropertyReportGrid
      commands={<RefreshCommand />}
      views={PROPERTY_REPORT_VIEWS("/reports/submarket")}
      listKey="report-submarket"
      savedColumns={saved}
      defaultSort={{ key: "soldDate", dir: "desc" }}
      emptyText="No closed sales yet."
      columns={[
        { key: "property", label: "Property", kind: "link", hrefKey: "href" },
        { key: "state", label: "State" },
        { key: "city", label: "City" },
        { key: "submarket", label: "Submarket" },
        { key: "sf", label: "SF", kind: "number" },
        { key: "soldLabel", label: "Sold", sortKey: "soldDate", type: "date" },
        { key: "priceLabel", label: "Sale price", sortKey: "price", type: "money" },
        { key: "psfLabel", label: "Price / SF", sortKey: "psf", type: "money" },
        { key: "portfolio", label: "Portfolio" },
        { key: "deal", label: "Deal", kind: "link", hrefKey: "dealHref" },
        { key: "buyer", label: "Buyer", multi: true },
        { key: "seller", label: "Seller", multi: true },
        { key: "acres", label: "AC", kind: "number", defaultHidden: true },
        { key: "ios", label: "IOS Deal", defaultHidden: true },
        { key: "leadBrokers", label: "Lead broker", multi: true, defaultHidden: true },
      ]}
      rows={rows.map((r) => {
        const portfolio = r.deal.propertyCount > 1;
        // Price per SF only where the price is for this property alone.
        const psf = portfolio ? null : pricePerSf(r.price, r.sf ?? 0);
        return {
          id: `${r.dealId}-${r.id}`,
          property: [r.name, r.address, r.designation].filter(Boolean).join(" — ") || "(no address)",
          href: `/properties/${r.id}`,
          state: r.state,
          city: r.city,
          submarket: r.submarket ?? "Not set",
          sf: r.sf,
          soldDate: r.deal.closeDate,
          soldLabel: day(r.deal.closeDate),
          price: r.price,
          priceLabel: formatMoney(r.price, true),
          psf,
          psfLabel: formatPsf(psf),
          portfolio: portfolio ? `Part of portfolio: ${r.deal.dealName}` : null,
          deal: r.deal.dealName,
          dealHref: `/deals/${r.dealId}`,
          buyer: r.deal.sideB,
          seller: r.deal.sideA,
          acres: r.acres,
          ios: r.deal.isIos ? "Yes" : null,
          leadBrokers: r.deal.leadBrokers,
        };
      })}
    />
  );
}
