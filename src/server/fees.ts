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
    ? await db.select({ id: deals.id, outside: deals.outsideCommission, note: deals.outsideCommissionNote }).from(deals).where(and(inArray(deals.id, ids), isNull(deals.archivedAt)))
    : [];
  const outside = new Map(outsideRows.map((r) => [r.id, num(r.outside)]));
  const notes = new Map(outsideRows.map((r) => [r.id, r.note?.trim() || null]));
  return closed.map((d) => ({ deal: d, outside: outside.get(d.id) ?? null, outsideNote: (outside.get(d.id) ?? 0) > 0 || notes.get(d.id) ? (notes.get(d.id) ?? null) : null, inHouse: num(d.inHouseGross), fee: num(d.totalCommission) }));
}
