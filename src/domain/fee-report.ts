/**
 * The Fee summary (PRD §6): total commission, outside commission and in-house gross
 * for closed deals in a period. Quarters use close_date. A single quarter breaks down
 * by month; anything longer breaks down by calendar quarter. IOS Deals are their own
 * line, apart from ICM. Pure — the page loads the deals, this shapes them.
 */
import type { Period } from "@/domain/opportunity-report";

export type FeeDeal = {
  id: string;
  isIos: boolean;
  closeDate: string | null;
  fee: number | null;
  outside: number | null;
  inHouse: number | null;
};

export type FeeTotals = { count: number; fee: number; outside: number; inHouse: number };
export type FeeBucket = { key: string; label: string; totals: FeeTotals };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function feeTotals(deals: FeeDeal[]): FeeTotals {
  const t = { count: 0, fee: 0, outside: 0, inHouse: 0 };
  for (const d of deals) {
    t.count += 1;
    t.fee += d.fee ?? 0;
    t.outside += d.outside ?? 0;
    t.inHouse += d.inHouse ?? 0;
  }
  return t;
}

/** Months when the period sits inside one calendar quarter, otherwise quarters. */
export function feeBuckets(deals: FeeDeal[], period: Period): FeeBucket[] {
  const [fy, fm] = period.from.split("-").map(Number);
  const [ty, tm] = period.to.split("-").map(Number);
  const monthly = fy === ty && Math.floor((fm - 1) / 3) === Math.floor((tm - 1) / 3);
  const keyOf = (y: number, m: number) => (monthly ? `${y}-${String(m).padStart(2, "0")}` : `${y}-Q${Math.floor((m - 1) / 3) + 1}`);
  const labelOf = (y: number, m: number) => (monthly ? `${MONTHS[m - 1]} ${y}` : `Q${Math.floor((m - 1) / 3) + 1} ${y}`);
  const order: FeeBucket[] = [];
  const seen = new Set<string>();
  for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, (m = 1)) : m++) {
    const key = keyOf(y, m);
    if (!seen.has(key)) {
      seen.add(key);
      order.push({ key, label: labelOf(y, m), totals: { count: 0, fee: 0, outside: 0, inHouse: 0 } });
    }
  }
  const byKey = new Map(order.map((b) => [b.key, b]));
  const groups = new Map<string, FeeDeal[]>();
  for (const d of deals) {
    if (!d.closeDate) continue;
    const y = Number(d.closeDate.slice(0, 4));
    const m = Number(d.closeDate.slice(5, 7));
    const k = keyOf(y, m);
    groups.set(k, [...(groups.get(k) ?? []), d]);
  }
  for (const [k, ds] of groups) if (byKey.has(k)) byKey.get(k)!.totals = feeTotals(ds);
  return order;
}
