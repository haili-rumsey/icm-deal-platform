import "server-only";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { dealProperties, deals, marketCities, markets, properties } from "@/db/schema";
import { dealValue } from "@/domain/stages";
import type { RevenueDeal } from "@/domain/revenue-report";
import { listDeals } from "@/server/deals";

const num = (v: string | null) => (v === null ? null : Number(v));

/**
 * Every closed deal (archived ones are skipped by listDeals) with its fee, outside
 * fee and the metros its properties sit in. A property's metro comes from its city
 * (the Geography screen's city → market list); no match → no metro → "Other".
 */
export async function closedRevenueDeals(): Promise<{ deals: RevenueDeal[]; metroOrder: string[]; noCloseDate: number }> {
  const closed = await listDeals({ view: "closed" });
  const ids = closed.map((d) => d.id);
  const [outsideRows, metroRows, marketRows] = await Promise.all([
    ids.length ? db.select({ id: deals.id, outside: deals.outsideCommission }).from(deals).where(and(inArray(deals.id, ids), isNull(deals.archivedAt))) : [],
    ids.length
      ? db
          .select({ dealId: dealProperties.dealId, metro: markets.name })
          .from(dealProperties)
          .innerJoin(properties, eq(properties.id, dealProperties.propertyId))
          .leftJoin(
            marketCities,
            and(sql`lower(trim(${marketCities.city})) = lower(trim(${properties.city}))`, sql`upper(trim(${marketCities.state})) = upper(trim(${properties.state}))`),
          )
          .leftJoin(markets, eq(markets.id, marketCities.marketId))
          .where(inArray(dealProperties.dealId, ids))
      : [],
    db.select({ name: markets.name }).from(markets).orderBy(asc(markets.sortOrder), asc(markets.name)),
  ]);
  const outside = new Map(outsideRows.map((r) => [r.id, num(r.outside)]));
  const metros = new Map<string, Set<string>>();
  for (const r of metroRows) {
    const set = metros.get(r.dealId) ?? new Set<string>();
    if (r.metro) set.add(r.metro);
    metros.set(r.dealId, set);
  }
  const withDate = closed.filter((d) => d.closeDate);
  return {
    noCloseDate: closed.length - withDate.length,
    metroOrder: marketRows.map((m) => m.name),
    deals: withDate.map((d) => ({
      id: d.id,
      name: d.dealName,
      isIos: d.isIos,
      closeDate: d.closeDate,
      value: dealValue(d).value,
      fee: num(d.totalCommission),
      outside: outside.get(d.id) ?? null,
      metros: [...(metros.get(d.id) ?? [])],
    })),
  };
}
