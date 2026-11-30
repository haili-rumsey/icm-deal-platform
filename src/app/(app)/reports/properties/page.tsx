import { RefreshCommand } from "@/components/command-bar";
import { PropertyReportGrid } from "../property-report-grid";
import { formatMoney } from "@/domain/stages";
import { myListLayout } from "@/server/list-layouts";
import { listAllProperties } from "@/server/property-report";
import { PROPERTY_REPORT_VIEWS } from "../property-views";

/**
 * All properties (Haili, 2026-11-30): every property with the deal(s) it is on and where
 * each stands — Active, Sold, Closed, Track, Dead or Lost. Search with Quick find; filter any column.
 */
export default async function AllPropertiesReportPage() {
  const [rows, saved] = await Promise.all([listAllProperties(), myListLayout("report-properties")]);

  return (
    <PropertyReportGrid
      commands={<RefreshCommand />}
      views={PROPERTY_REPORT_VIEWS("/reports/properties")}
      listKey="report-properties"
      savedColumns={saved}
      defaultSort={{ key: "property", dir: "asc" }}
      emptyText="No properties yet."
      columns={[
        { key: "property", label: "Property", kind: "link", hrefKey: "href" },
        { key: "status", label: "Status" },
        { key: "stage", label: "Deal stage" },
        { key: "deal", label: "Deal", kind: "link", hrefKey: "dealHref" },
        { key: "state", label: "State" },
        { key: "city", label: "City" },
        { key: "submarket", label: "Submarket" },
        { key: "sf", label: "SF", kind: "number" },
        { key: "buildingClass", label: "Class" },
        { key: "clearHeight", label: "Clear height" },
        { key: "configuration", label: "Configuration" },
        { key: "valueLabel", label: "Deal value", sortKey: "value", type: "money", defaultHidden: true },
        { key: "portfolio", label: "Portfolio", defaultHidden: true },
        { key: "seller", label: "Seller", multi: true, defaultHidden: true },
        { key: "buyer", label: "Buyer", multi: true, defaultHidden: true },
        { key: "leadAnalyst", label: "Lead analyst", defaultHidden: true },
        { key: "acres", label: "AC", kind: "number", defaultHidden: true },
      ]}
      rows={rows.map((r) => ({
        id: `${r.deal?.id ?? "none"}-${r.id}`,
        property: [r.name, r.address, r.designation].filter(Boolean).join(" — ") || "(no address)",
        href: `/properties/${r.id}`,
        status: r.status,
        stage: r.deal?.stage ?? null,
        deal: r.deal?.dealName ?? null,
        dealHref: r.deal ? `/deals/${r.deal.id}` : null,
        state: r.state,
        city: r.city,
        submarket: r.submarket ?? "Not set",
        sf: r.sf,
        buildingClass: r.buildingClass,
        clearHeight: r.clearHeight === null ? null : `${Number(r.clearHeight)} ft`,
        configuration: r.configuration,
        value: r.value,
        valueLabel: formatMoney(r.value, true),
        portfolio: r.deal && r.portfolio ? `Part of portfolio: ${r.deal.dealName}` : null,
        seller: r.deal?.sideA ?? null,
        buyer: r.deal?.sideB ?? null,
        leadAnalyst: r.deal?.leadAnalyst ?? null,
        acres: r.acres,
      }))}
    />
  );
}
