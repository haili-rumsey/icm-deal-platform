import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { dealProperties, properties, submarkets } from "@/db/schema";
import { dealValue } from "@/domain/stages";
import { listDeals } from "@/server/deals";

/**
 * The Submarket report (PRD §6): every property in a closed sale, with the deal it
 * sold in. Price is the deal's (never split across properties); a property in a
 * multi-property deal is marked "Part of portfolio: <deal>". Archived deals are
 * skipped by listDeals. Leases, equity, debt, consulting and referral deals aren't sales.
 */
export async function listSoldProperties() {
  const sales = (await listDeals({ view: "closed" })).filter((d) => d.dealType === "Sale");
  const byDeal = new Map(sales.map((d) => [d.id, d]));
  const ids = sales.map((d) => d.id);
  const rows = ids.length
    ? await db
        .select({
          dealId: dealProperties.dealId,
          id: properties.id,
          name: properties.name,
          address: properties.address,
          designation: properties.buildingDesignation,
          city: properties.city,
          state: properties.state,
          sf: properties.buildingSf,
          acres: properties.acreage,
          submarket: submarkets.name,
        })
        .from(dealProperties)
        .innerJoin(properties, eq(properties.id, dealProperties.propertyId))
        .leftJoin(submarkets, eq(submarkets.id, properties.submarketId))
        .where(inArray(dealProperties.dealId, ids))
        .orderBy(asc(properties.address))
    : [];
  return rows.map((r) => {
    const d = byDeal.get(r.dealId)!;
    return { ...r, deal: d, price: dealValue(d).value };
  });
}
