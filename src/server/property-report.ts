import "server-only";
import { asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { dealProperties, properties, submarkets } from "@/db/schema";
import { dealValue } from "@/domain/stages";
import { listDeals } from "@/server/deals";

export type PropertyStatus = "Active" | "Sold" | "Closed" | "Track" | "Dead" | "Lost" | "No deal";

/** How a deal's stage reads on the property report. A closed sale is "Sold"; other closed deals (leases…) are "Closed". */
export function propertyStatus(stage: string, dealType: string | null): PropertyStatus {
  if (stage === "Closed") return dealType === "Sale" ? "Sold" : "Closed";
  if (stage === "Track" || stage === "Dead" || stage === "Lost") return stage;
  return "Active";
}

/**
 * The All properties report (Haili, 2026-11-30): every property, with one row per deal it
 * is on — active, closed (sold), Track, Dead or Lost — so a building that went Dead and
 * later sold shows both. A property on no deal still shows ("No deal"). Archived
 * properties and archived deals (e.g. combined away) are left out.
 */
export async function listAllProperties() {
  const [props, links, allDeals] = await Promise.all([
    db
      .select({
        id: properties.id,
        name: properties.name,
        address: properties.address,
        designation: properties.buildingDesignation,
        city: properties.city,
        state: properties.state,
        sf: properties.buildingSf,
        acres: properties.acreage,
        buildingClass: properties.buildingClass,
        clearHeight: properties.clearHeightFt,
        configuration: properties.configuration,
        submarket: submarkets.name,
      })
      .from(properties)
      .leftJoin(submarkets, eq(submarkets.id, properties.submarketId))
      .where(isNull(properties.archivedAt))
      .orderBy(asc(properties.address)),
    db.select({ dealId: dealProperties.dealId, propertyId: dealProperties.propertyId }).from(dealProperties),
    listDeals({ view: "all" }),
  ]);
  const dealById = new Map(allDeals.map((d) => [d.id, d]));
  const dealsByProperty = new Map<string, typeof allDeals>();
  for (const l of links) {
    const d = dealById.get(l.dealId);
    if (!d) continue; // archived deal
    dealsByProperty.set(l.propertyId, [...(dealsByProperty.get(l.propertyId) ?? []), d]);
  }
  type Deal = Awaited<ReturnType<typeof listDeals>>[number];
  const out: (((typeof props)[number]) & { deal: Deal | null; status: PropertyStatus; value: number | null; portfolio: boolean })[] = [];
  for (const p of props) {
    const ds = dealsByProperty.get(p.id) ?? [];
    if (ds.length === 0) out.push({ ...p, deal: null, status: "No deal", value: null, portfolio: false });
    for (const d of ds) out.push({ ...p, deal: d, status: propertyStatus(d.stage, d.dealType), value: dealValue(d).value, portfolio: d.propertyCount > 1 });
  }
  return out;
}
