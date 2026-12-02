import "server-only";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { changeLog, deals } from "@/db/schema";
import { ACTIVE_STAGES } from "@/domain/stages";
import type { Stage } from "@/domain/options";

export const PARKED_STAGES: Stage[] = ["Track", "Dead", "Lost"];

/**
 * Dashboard stage chart (Haili 2026-12-02), for one year:
 * - active stages: deals sitting in each stage right now;
 * - Closed: deals with a close date in the year;
 * - Track / Dead / Lost: deals in that stage now whose move into it happened in the year
 *   (read from the change log, which only holds moves since it started on 2026-11-16).
 * Archived deals are skipped.
 */
export async function stageSnapshot(year: number): Promise<Record<string, number>> {
  const yearStart = new Date(`${year}-01-01T00:00:00-06:00`);
  const yearEnd = new Date(`${year + 1}-01-01T00:00:00-06:00`);

  const [activeRows, closedRows, parkedRows] = await Promise.all([
    db
      .select({ stage: deals.stage, n: sql<number>`count(*)::int` })
      .from(deals)
      .where(and(isNull(deals.archivedAt), inArray(deals.stage, ACTIVE_STAGES)))
      .groupBy(deals.stage),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(deals)
      .where(and(isNull(deals.archivedAt), eq(deals.stage, "Closed"), gte(deals.closeDate, `${year}-01-01`), lte(deals.closeDate, `${year}-12-31`))),
    db
      .select({ stage: deals.stage, n: sql<number>`count(*)::int` })
      .from(deals)
      .where(
        and(
          isNull(deals.archivedAt),
          inArray(deals.stage, PARKED_STAGES),
          sql`exists (select 1 from ${changeLog} c where c.kind = 'stage_change' and c.record_type = 'deal' and c.record_id = ${deals.id}
              and c.to_stage = ${deals.stage}::text and c.occurred_at >= ${yearStart} and c.occurred_at < ${yearEnd})`,
        ),
      )
      .groupBy(deals.stage),
  ]);

  const out: Record<string, number> = {};
  for (const s of [...ACTIVE_STAGES, "Closed", ...PARKED_STAGES]) out[s] = 0;
  for (const r of activeRows) out[r.stage] = r.n;
  out.Closed = closedRows[0]?.n ?? 0;
  for (const r of parkedRows) out[r.stage] = r.n;
  return out;
}
