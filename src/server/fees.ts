import "server-only";
import { and, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { deals } from "@/db/schema";
import { listDeals } from "@/server/deals";

const num = (v: string | null) => (v === null ? null : Number(v));

/** Every closed deal (archived ones are skipped) with its total, outside and in-house commission. */
export async function closedFeeDeals() {
  const closed = await listDeals({ view: "closed" });
  const ids = closed.map((d) => d.id);
  const outsideRows = ids.length
    ? await db.select({ id: deals.id, outside: deals.outsideCommission }).from(deals).where(and(inArray(deals.id, ids), isNull(deals.archivedAt)))
    : [];
  const outside = new Map(outsideRows.map((r) => [r.id, num(r.outside)]));
  return closed.map((d) => ({ deal: d, outside: outside.get(d.id) ?? null, inHouse: num(d.inHouseGross), fee: num(d.totalCommission) }));
}
