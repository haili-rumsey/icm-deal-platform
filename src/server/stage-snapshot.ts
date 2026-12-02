import "server-only";
import { and, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { changeLog } from "@/db/schema";
import { ACTIVE_STAGES, dealValue } from "@/domain/stages";
import type { Stage } from "@/domain/options";
import { listDeals } from "@/server/deals";

export const PARKED_STAGES: Stage[] = ["Track", "Dead", "Lost"];

export type StageTotal = { count: number; value: number; fee: number; withFee: number };

/**
 * Dashboard stage chart (Haili 2026-12-02), for one year — deal count and total deal value per stage:
 * - active stages: deals sitting in each stage right now;
 * - Closed: deals with a close date in the year;
 * - Track / Dead / Lost: deals in that stage now whose move into it happened in the year
 *   (read from the change log, which only holds moves since it started on 2026-11-16).
 * Deal value is the stage's own price (dealValue — same as the Pipeline report); a missing price adds $0.
 * Archived deals are skipped (listDeals).
 */
export async function stageSnapshot(year: number): Promise<Record<string, StageTotal>> {
  const yearStart = new Date(`${year}-01-01T00:00:00-06:00`);
  const yearEnd = new Date(`${year + 1}-01-01T00:00:00-06:00`);

  const [all, moves] = await Promise.all([
    listDeals({ view: "all" }),
    db
      .select({ id: changeLog.recordId, to: changeLog.toStage })
      .from(changeLog)
      .where(and(eq(changeLog.kind, "stage_change"), eq(changeLog.recordType, "deal"), gte(changeLog.occurredAt, yearStart), lt(changeLog.occurredAt, yearEnd))),
  ]);
  const movedInto = new Set(moves.map((m) => `${m.id}|${m.to}`));

  const out: Record<string, StageTotal> = {};
  for (const s of [...ACTIVE_STAGES, "Closed", ...PARKED_STAGES]) out[s] = { count: 0, value: 0, fee: 0, withFee: 0 };
  for (const d of all) {
    const s = d.stage as Stage;
    const counts =
      ACTIVE_STAGES.includes(s) ||
      (s === "Closed" && !!d.closeDate && d.closeDate >= `${year}-01-01` && d.closeDate <= `${year}-12-31`) ||
      (PARKED_STAGES.includes(s) && movedInto.has(`${d.id}|${s}`));
    if (!counts) continue;
    out[s].count += 1;
    out[s].value += dealValue(d).value ?? 0;
    const fee = d.totalCommission === null || d.totalCommission === "" ? null : Number(d.totalCommission);
    if (fee) {
      out[s].fee += fee;
      out[s].withFee += 1;
    }
  }
  return out;
}
