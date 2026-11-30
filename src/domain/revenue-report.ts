/**
 * The Revenue report (PRD §6 "Quarterly revenue" + "Year over year", modeled on
 * Context/YOY Stats.xlsx): closed deals and fees by calendar quarter, one year
 * against the one before, ICM vs IOS, and deals/fees by metro.
 *
 * Quarters use close_date. A deal with properties in two metros counts in EACH
 * metro (Haili, 2026-11-30) — so metro tables can add up to more than the real
 * total; `multiMetroDeals` lists them for the report's footnote. Pure — the page
 * loads the deals, this shapes them.
 */

export const OTHER_METRO = "Other / not mapped";

export type RevenueDeal = {
  id: string;
  name: string;
  isIos: boolean;
  closeDate: string | null;
  value: number | null;
  /** Total commission. */
  fee: number | null;
  outside: number | null;
  /** Every metro the deal's properties are in (market names); [] when none. */
  metros: string[];
};

export type Totals = { count: number; icm: number; ios: number; value: number; fee: number; outside: number };

const empty = (): Totals => ({ count: 0, icm: 0, ios: 0, value: 0, fee: 0, outside: 0 });

function add(t: Totals, d: RevenueDeal) {
  t.count += 1;
  if (d.isIos) t.ios += 1;
  else t.icm += 1;
  t.value += d.value ?? 0;
  t.fee += d.fee ?? 0;
  t.outside += d.outside ?? 0;
}

export function totalsOf(deals: RevenueDeal[]): Totals {
  const t = empty();
  for (const d of deals) add(t, d);
  return t;
}

export const yearOf = (d: RevenueDeal) => (d.closeDate ? Number(d.closeDate.slice(0, 4)) : null);
export const quarterOf = (d: RevenueDeal) => (d.closeDate ? Math.floor((Number(d.closeDate.slice(5, 7)) - 1) / 3) + 1 : null);

export const inYear = (deals: RevenueDeal[], year: number) => deals.filter((d) => yearOf(d) === year);

/** Q1–Q4 totals for one year, plus the year. */
export function byQuarter(deals: RevenueDeal[], year: number) {
  const yearDeals = inYear(deals, year);
  const quarters = [1, 2, 3, 4].map((q) => totalsOf(yearDeals.filter((d) => quarterOf(d) === q)));
  return { quarters, year: totalsOf(yearDeals) };
}

/** Metros that appear in these deals, in the controlled list's order, "Other" last. */
export function metrosIn(deals: RevenueDeal[], order: string[]) {
  const seen = new Set<string>();
  for (const d of deals) for (const m of d.metros.length ? d.metros : [OTHER_METRO]) seen.add(m);
  const rank = (m: string) => (m === OTHER_METRO ? Infinity : order.indexOf(m) === -1 ? order.length : order.indexOf(m));
  return [...seen].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

const inMetro = (deals: RevenueDeal[], metro: string) =>
  deals.filter((d) => (d.metros.length ? d.metros.includes(metro) : metro === OTHER_METRO));

/** Deals and fees per metro for one year; each quarter's deal count per metro too. */
export function byMetro(deals: RevenueDeal[], year: number, metros: string[]) {
  const yearDeals = inYear(deals, year);
  return metros.map((metro) => {
    const ds = inMetro(yearDeals, metro);
    return {
      metro,
      quarters: [1, 2, 3, 4].map((q) => ds.filter((d) => quarterOf(d) === q).length),
      totals: totalsOf(ds),
    };
  });
}

/** Deals in the given years that sit in more than one metro — counted once per metro. */
export function multiMetroDeals(deals: RevenueDeal[], years: number[]) {
  return deals
    .filter((d) => d.metros.length > 1 && years.includes(yearOf(d) ?? -1))
    .sort((a, b) => (a.closeDate ?? "").localeCompare(b.closeDate ?? ""))
    .map((d) => ({ id: d.id, name: d.name, closeDate: d.closeDate, metros: d.metros }));
}

/** Percent change from `before` to `now`; null when there's nothing to compare. */
export function pctChange(now: number, before: number) {
  return before === 0 ? null : (now - before) / before;
}

export function yearChoices(deals: RevenueDeal[], thisYear: number) {
  const first = deals.reduce<number>((m, d) => Math.min(m, yearOf(d) ?? m), thisYear);
  const out: number[] = [];
  for (let y = thisYear; y >= first; y--) out.push(y);
  return out;
}
