import "server-only";
import { and, eq, isNull, or, ne } from "drizzle-orm";
import { db } from "@/db";
import { bids, companies, contacts, dealParties } from "@/db/schema";
import { ACTIVE_STAGES, dealValue } from "@/domain/stages";
import { partyLabel, PRIVATE_INVESTORS_NAME, type DealType, type Stage } from "@/domain/options";
import { listDeals } from "@/server/deals";

/**
 * Company report (PRD §6, Haili chose "summary + activity" on 2026-12-02): what each company
 * is bidding on, selling and has bought. Every deal-party row credits its company, so both
 * partners in a JV get full credit. "Selling" includes active listings as well as closed
 * sales; bids include every round. Archived deals and companies are left out, and Stream
 * itself (a party only by accident) is never listed.
 */

export type ActivityRow = {
  id: string;
  companyId: string;
  company: string;
  strategies: string[];
  types: string[];
  /** Seller / Buyer (or Sponsor / Lender… by deal type), or Bidder. */
  role: string;
  kind: "party" | "bid";
  side: "A" | "B" | null;
  dealId: string;
  dealName: string;
  dealType: DealType | null;
  stage: Stage;
  isIos: boolean;
  /** Bid date for a bid; close date for a party on a closed deal; otherwise none. */
  date: string | null;
  /** The bid amount for a bid; the deal's value for a party. */
  amount: number | null;
  /** For bids: Awarded / Fell out / Verbal; for parties: Closed / Active / Track / Dead / Lost. */
  status: string;
  contact: string | null;
  cities: string | null;
  submarkets: string | null;
};

const num = (v: string | null) => (v === null || v === "" ? null : Number(v));

function partyStatus(stage: Stage) {
  if (stage === "Closed") return "Closed";
  if (ACTIVE_STAGES.includes(stage)) return "Active";
  return stage; // Track, Dead, Lost
}

export async function listCompanyActivity(companyId?: string): Promise<ActivityRow[]> {
  const companyFilter = (col: typeof dealParties.companyId | typeof bids.companyId) =>
    and(isNull(companies.archivedAt), or(isNull(companies.systemKey), ne(companies.systemKey, "stream")), companyId ? eq(col, companyId) : undefined);

  const [allDeals, parties, bidRows] = await Promise.all([
    listDeals({ view: "all" }), // skips archived deals
    db
      .select({
        id: dealParties.id,
        dealId: dealParties.dealId,
        side: dealParties.side,
        companyId: companies.id,
        company: companies.name,
        strategies: companies.investmentStrategies,
        types: companies.types,
        contactFirst: contacts.firstName,
        contactLast: contacts.lastName,
      })
      .from(dealParties)
      .innerJoin(companies, eq(companies.id, dealParties.companyId))
      .leftJoin(contacts, eq(contacts.id, dealParties.contactId))
      .where(companyFilter(dealParties.companyId)),
    db
      .select({
        id: bids.id,
        dealId: bids.dealId,
        companyId: companies.id,
        company: companies.name,
        strategies: companies.investmentStrategies,
        types: companies.types,
        contactFirst: contacts.firstName,
        contactLast: contacts.lastName,
        amount: bids.bidAmount,
        date: bids.bidDate,
        round: bids.bidRound,
        isAwarded: bids.isAwarded,
        fellOut: bids.fellOut,
        isVerbal: bids.isVerbal,
      })
      .from(bids)
      .innerJoin(companies, eq(companies.id, bids.companyId))
      .leftJoin(contacts, eq(contacts.id, bids.contactId))
      .where(companyFilter(bids.companyId)),
  ]);

  const dealById = new Map(allDeals.map((d) => [d.id, d]));
  const contactName = (f: string | null, l: string | null) => (f || l ? [f, l].filter(Boolean).join(" ") : null);
  // A Private Investors row names the person, so individuals stay distinguishable.
  const label = (company: string, contact: string | null) => (company === PRIVATE_INVESTORS_NAME && contact ? `${company} (${contact})` : company);

  const out: ActivityRow[] = [];
  for (const p of parties) {
    const d = dealById.get(p.dealId);
    if (!d) continue;
    const contact = contactName(p.contactFirst, p.contactLast);
    out.push({
      id: `p-${p.id}`,
      companyId: p.companyId,
      company: label(p.company, contact),
      strategies: p.strategies,
      types: p.types,
      role: partyLabel(d.dealType, p.side),
      kind: "party",
      side: p.side,
      dealId: d.id,
      dealName: d.dealName,
      dealType: d.dealType,
      stage: d.stage,
      isIos: d.isIos,
      date: d.stage === "Closed" ? d.closeDate : null,
      amount: dealValue(d).value,
      status: partyStatus(d.stage),
      contact,
      cities: d.cities,
      submarkets: d.submarkets,
    });
  }
  for (const b of bidRows) {
    const d = dealById.get(b.dealId);
    if (!d) continue;
    const contact = contactName(b.contactFirst, b.contactLast);
    out.push({
      id: `b-${b.id}`,
      companyId: b.companyId,
      company: label(b.company, contact),
      strategies: b.strategies,
      types: b.types,
      role: b.round ? `Bidder · ${b.round}` : "Bidder",
      kind: "bid",
      side: null,
      dealId: d.id,
      dealName: d.dealName,
      dealType: d.dealType,
      stage: d.stage,
      isIos: d.isIos,
      date: b.date,
      amount: num(b.amount),
      status: b.fellOut ? "Fell out" : b.isAwarded ? "Awarded" : b.isVerbal ? "Verbal" : "LOI",
      contact,
      cities: d.cities,
      submarkets: d.submarkets,
    });
  }
  return out;
}

export type CompanySummary = {
  companyId: string;
  company: string;
  strategies: string[];
  types: string[];
  /** Distinct deals the company bid on. */
  dealsBidOn: number;
  bids: number;
  /** Sale deals: side A, still active (BOV 1 → Under Contract, Off Market). */
  sellingNow: number;
  /** Closed sales on side A. */
  sold: number;
  /** Closed sales on side B. */
  bought: number;
  /** Closed deals of any other type (equity, debt, lease, consulting, referral), either side. */
  otherClosed: number;
  /** Value of every closed deal the company was a party to (each JV partner credited in full). */
  closedVolume: number;
  lastActivity: string | null;
};

/** One row per company, rolled up from its activity. Private Investors is one row. */
export function summarize(rows: ActivityRow[]): CompanySummary[] {
  const by = new Map<string, CompanySummary & { bidDeals: Set<string>; closedDeals: Set<string> }>();
  for (const r of rows) {
    let s = by.get(r.companyId);
    if (!s) {
      s = {
        companyId: r.companyId,
        company: r.company.startsWith(`${PRIVATE_INVESTORS_NAME} (`) ? PRIVATE_INVESTORS_NAME : r.company,
        strategies: r.strategies,
        types: r.types,
        dealsBidOn: 0,
        bids: 0,
        sellingNow: 0,
        sold: 0,
        bought: 0,
        otherClosed: 0,
        closedVolume: 0,
        lastActivity: null,
        bidDeals: new Set(),
        closedDeals: new Set(),
      };
      by.set(r.companyId, s);
    }
    if (r.kind === "bid") {
      s.bids += 1;
      s.bidDeals.add(r.dealId);
    } else {
      const isSale = r.dealType === "Sale";
      if (r.stage === "Closed") {
        if (isSale && r.side === "A") s.sold += 1;
        else if (isSale && r.side === "B") s.bought += 1;
        else s.otherClosed += 1;
        // A company on both sides of one deal (rare) counts its value once.
        if (!s.closedDeals.has(r.dealId)) s.closedVolume += r.amount ?? 0;
        s.closedDeals.add(r.dealId);
      } else if (isSale && r.side === "A" && ACTIVE_STAGES.includes(r.stage)) {
        s.sellingNow += 1;
      }
    }
    if (r.date && (!s.lastActivity || r.date > s.lastActivity)) s.lastActivity = r.date;
  }
  return [...by.values()].map((s) => {
    const { bidDeals, ...rest } = s;
    delete (rest as Partial<typeof s>).closedDeals;
    return { ...rest, dealsBidOn: bidDeals.size };
  });
}
