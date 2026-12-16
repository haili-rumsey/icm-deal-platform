import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { bidEvents, bids, companies, contacts, dealParties, deals, notes, type BidEventKind } from "@/db/schema";
import type { BidRound } from "@/domain/options";

/**
 * Bids (milestone 2.1). One row per bidder per round, attached to the company. Awarding a bid
 * marks the buyer: it becomes the deal's only awarded bid, its company (and contact) is added
 * to side B if not already there, and the deal's sale price fills from the bid amount when the
 * sale price is blank — replacing an existing price only when the person confirms it (Haili,
 * 2026-11-09).
 *
 * 2026-12-16 (Haili): "fell out" is called "dropped" on screen (the database keeps the fell_out
 * names); an awarded bid can record retrades (the deal's sale price follows automatically); a
 * dropped bid can be re-awarded — "by mistake" erases the drop, "dropped, then came back" keeps
 * it on record. Every award, drop, re-award and retrade is logged in bid_events for reporting.
 */

export type BidInput = {
  companyId: string;
  contactId: string | null;
  bidRound: BidRound | null;
  bidAmount: string | null;
  bidDate: string | null;
  isVerbal: boolean;
  toured: boolean;
  ddPeriodDays: number | null;
  closingPeriodDays: number | null;
  initialEm: string | null;
  additionalEm: string | null;
  debtNotes: string | null;
  notes: string | null;
};

export type BidEvent = {
  id: string;
  kind: BidEventKind;
  eventDate: string;
  amount: string | null;
  note: string | null;
};

export type BidRow = Awaited<ReturnType<typeof listBids>>[number];

export async function listBids(dealId: string) {
  const [rows, events] = await Promise.all([
    db
      .select({
        id: bids.id,
        companyId: bids.companyId,
        companyName: companies.name,
        contactId: bids.contactId,
        contactName: sql<string | null>`${contacts.firstName} || ' ' || ${contacts.lastName}`,
        bidRound: bids.bidRound,
        bidAmount: bids.bidAmount,
        bidDate: bids.bidDate,
        isVerbal: bids.isVerbal,
        toured: bids.toured,
        isAwarded: bids.isAwarded,
        fellOut: bids.fellOut,
        fellOutDate: bids.fellOutDate,
        fellOutNote: bids.fellOutNote,
        awardedAmount: bids.awardedAmount,
        retradedAmount: bids.retradedAmount,
        ddPeriodDays: bids.ddPeriodDays,
        closingPeriodDays: bids.closingPeriodDays,
        initialEm: bids.initialEm,
        additionalEm: bids.additionalEm,
        debtNotes: bids.debtNotes,
        notes: bids.notes,
      })
      .from(bids)
      .innerJoin(companies, eq(companies.id, bids.companyId))
      .leftJoin(contacts, eq(contacts.id, bids.contactId))
      .where(eq(bids.dealId, dealId))
      .orderBy(asc(companies.name), asc(bids.bidRound)),
    db
      .select({
        id: bidEvents.id,
        bidId: bidEvents.bidId,
        kind: bidEvents.kind,
        eventDate: bidEvents.eventDate,
        amount: bidEvents.amount,
        note: bidEvents.note,
      })
      .from(bidEvents)
      .where(eq(bidEvents.dealId, dealId))
      .orderBy(asc(bidEvents.eventDate), asc(bidEvents.createdAt)),
  ]);
  return rows.map((r) => {
    const history: BidEvent[] = events.filter((e) => e.bidId === r.id);
    return { ...r, history, reawarded: history.some((e) => e.kind === "Re-awarded") };
  });
}

const touch = (dealId: string, byId: string) =>
  db.update(deals).set({ lastModifiedAt: new Date(), lastModifiedById: byId }).where(eq(deals.id, dealId));

/** Today in Central time, as "YYYY-MM-DD". */
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Chicago" });
const mdY = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}/${y}`;
};

/** Subjects of the note logged automatically when an awarded bid drops (old and new wording). */
const DROP_NOTE_SUBJECTS = ["Awarded bid dropped", "Awarded bid fell out"];

export async function createBid(dealId: string, input: BidInput, byId: string) {
  await db.batch([db.insert(bids).values({ ...input, dealId, createdById: byId, lastModifiedById: byId }), touch(dealId, byId)]);
}

export async function updateBid(dealId: string, bidId: string, input: BidInput, byId: string) {
  await db.batch([
    db
      .update(bids)
      .set({ ...input, lastModifiedAt: new Date(), lastModifiedById: byId })
      .where(and(eq(bids.id, bidId), eq(bids.dealId, dealId))),
    touch(dealId, byId),
  ]);
}

export async function deleteBid(dealId: string, bidId: string, byId: string) {
  await db.batch([db.delete(bids).where(and(eq(bids.id, bidId), eq(bids.dealId, dealId))), touch(dealId, byId)]);
}

export type AwardResult =
  /** Done. */
  | { ok: true }
  /** The deal already has a different sale price: ask before replacing it. */
  | { ok: false; confirmPrice: { current: string; bid: string } };

/**
 * Marks one bid as the winner. `price` decides an existing, different sale price: "ask" stops
 * and asks, "replace" overwrites it with the bid amount, "keep" leaves it. A blank sale price
 * is always filled from the bid.
 */
export async function awardBid(dealId: string, bidId: string, price: "ask" | "replace" | "keep", byId: string): Promise<AwardResult> {
  const [[bid], [deal], sideB] = await Promise.all([
    db.select().from(bids).where(and(eq(bids.id, bidId), eq(bids.dealId, dealId))),
    db.select({ closedPrice: deals.closedPrice }).from(deals).where(eq(deals.id, dealId)),
    db.select().from(dealParties).where(and(eq(dealParties.dealId, dealId), eq(dealParties.side, "B"))),
  ]);
  if (!bid || !deal || bid.fellOut) return { ok: true };

  const current = deal.closedPrice;
  const differs = current !== null && bid.bidAmount !== null && Number(current) !== Number(bid.bidAmount);
  if (differs && price === "ask") return { ok: false, confirmPrice: { current, bid: bid.bidAmount! } };
  const setPrice = bid.bidAmount !== null && (current === null || price === "replace");

  // Side B is seeded from the awarded bid and stays editable (PRD §1 Deal Party).
  const onSideB = sideB.some((p) => p.companyId === bid.companyId && (p.contactId ?? null) === (bid.contactId ?? null));
  const now = new Date();

  await db.batch([
    // Clear first so the one-awarded-bid rule is never briefly broken. Dropped bids keep their
    // award so the history shows who won first.
    db
      .update(bids)
      .set({ isAwarded: false })
      .where(and(eq(bids.dealId, dealId), ne(bids.id, bidId), eq(bids.fellOut, false))),
    db
      .update(bids)
      .set({ isAwarded: true, awardedAmount: bid.bidAmount, retradedAmount: null, lastModifiedAt: now, lastModifiedById: byId })
      .where(eq(bids.id, bidId)),
    db.insert(bidEvents).values({ bidId, dealId, kind: "Awarded", eventDate: today(), amount: bid.bidAmount, createdById: byId }),
    ...(onSideB ? [] : [db.insert(dealParties).values({ dealId, side: "B", companyId: bid.companyId, contactId: bid.contactId })]),
    db
      .update(deals)
      .set({ ...(setPrice ? { closedPrice: bid.bidAmount } : {}), lastModifiedAt: now, lastModifiedById: byId })
      .where(eq(deals.id, dealId)),
  ]);
  return { ok: true };
}

/**
 * An awarded bid that dropped before closing (2.2; was "fell out"). The bid stays awarded and is
 * marked dropped with its date and required note; its company is taken off the buyer side; the
 * deal goes back to Marketing (the stage it was in is kept, for a re-award); and the note is
 * logged on the bidder's company, tagged to the deal. Another bid can then be awarded.
 */
export async function markDropped(
  dealId: string,
  bidId: string,
  droppedDate: string | null,
  note: string,
  by: { userId: string; authorContactId: string | null },
) {
  const [[bid], [deal]] = await Promise.all([
    db.select().from(bids).where(and(eq(bids.id, bidId), eq(bids.dealId, dealId))),
    db.select({ stage: deals.stage }).from(deals).where(eq(deals.id, dealId)),
  ]);
  if (!bid || !deal || !bid.isAwarded || bid.fellOut) return;
  const now = new Date();
  const when = droppedDate ?? today();
  await db.batch([
    db
      .update(bids)
      .set({ fellOut: true, fellOutDate: when, fellOutNote: note, lastModifiedAt: now, lastModifiedById: by.userId })
      .where(eq(bids.id, bidId)),
    db.insert(bidEvents).values({ bidId, dealId, kind: "Dropped", eventDate: when, note, stageBefore: deal.stage, createdById: by.userId }),
    db.delete(dealParties).where(and(eq(dealParties.dealId, dealId), eq(dealParties.side, "B"), eq(dealParties.companyId, bid.companyId))),
    db.update(deals).set({ stage: "Marketing", lastModifiedAt: now, lastModifiedById: by.userId }).where(eq(deals.id, dealId)),
    db.insert(notes).values({
      companyId: bid.companyId,
      dealId,
      contactId: bid.contactId,
      authorId: by.authorContactId,
      enteredById: by.userId,
      source: "Internal",
      subject: "Awarded bid dropped",
      body: `Awarded bid dropped (${mdY(when)}): ${note}`,
      createdById: by.userId,
      lastModifiedById: by.userId,
    }),
  ]);
}

/**
 * A retrade on the awarded bid (Haili, 2026-12-16): the new price becomes the bid's "retraded to"
 * price and the deal's sale price, automatically. The price it was awarded at stays on the bid.
 */
export async function recordRetrade(dealId: string, bidId: string, newPrice: string, when: string | null, note: string | null, byId: string) {
  const [bid] = await db.select().from(bids).where(and(eq(bids.id, bidId), eq(bids.dealId, dealId)));
  if (!bid || !bid.isAwarded || bid.fellOut) return;
  const now = new Date();
  await db.batch([
    db
      .update(bids)
      .set({
        // Awards made before retrades were tracked have no saved "awarded at" — use the offer.
        awardedAmount: bid.awardedAmount ?? bid.bidAmount,
        retradedAmount: newPrice,
        lastModifiedAt: now,
        lastModifiedById: byId,
      })
      .where(eq(bids.id, bidId)),
    db.insert(bidEvents).values({ bidId, dealId, kind: "Retraded", eventDate: when ?? today(), amount: newPrice, note, createdById: byId }),
    db.update(deals).set({ closedPrice: newPrice, lastModifiedAt: now, lastModifiedById: byId }).where(eq(deals.id, dealId)),
  ]);
}

export type ReAwardResult = { ok: true } | { ok: false; message: string };

/**
 * Re-awards a dropped bid (Haili, 2026-12-16). Either way the buyer goes back on side B and the
 * deal returns to the stage it was in when the bid dropped (Awarded if that isn't known).
 * - "mistake": the drop is erased — its history entry and the automatic company note are
 *   deleted, so it's never counted as a drop.
 * - "comeback": the drop stays on record; the re-award is logged with its date and required
 *   note, also as a note on the bidder's company.
 */
export async function reAwardBid(
  dealId: string,
  bidId: string,
  mode: "mistake" | "comeback",
  when: string | null,
  note: string | null,
  by: { userId: string; authorContactId: string | null },
): Promise<ReAwardResult> {
  const [[bid], others, [lastDrop], sideB] = await Promise.all([
    db.select().from(bids).where(and(eq(bids.id, bidId), eq(bids.dealId, dealId))),
    db
      .select({ id: bids.id })
      .from(bids)
      .where(and(eq(bids.dealId, dealId), ne(bids.id, bidId), eq(bids.isAwarded, true), eq(bids.fellOut, false))),
    db
      .select()
      .from(bidEvents)
      .where(and(eq(bidEvents.bidId, bidId), eq(bidEvents.kind, "Dropped")))
      .orderBy(desc(bidEvents.createdAt))
      .limit(1),
    db.select().from(dealParties).where(and(eq(dealParties.dealId, dealId), eq(dealParties.side, "B"))),
  ]);
  if (!bid || !bid.fellOut) return { ok: true };
  if (others.length) return { ok: false, message: "Another bid is awarded on this deal. Remove that award first, then re-award this one." };

  const now = new Date();
  const stage = (lastDrop?.stageBefore ?? "Awarded") as typeof deals.$inferSelect.stage;
  const onSideB = sideB.some((p) => p.companyId === bid.companyId && (p.contactId ?? null) === (bid.contactId ?? null));
  const restoreBid = db
    .update(bids)
    .set({ isAwarded: true, fellOut: false, fellOutDate: null, fellOutNote: null, lastModifiedAt: now, lastModifiedById: by.userId })
    .where(eq(bids.id, bidId));
  const restoreStage = db.update(deals).set({ stage, lastModifiedAt: now, lastModifiedById: by.userId }).where(eq(deals.id, dealId));
  const restoreBuyer = onSideB ? [] : [db.insert(dealParties).values({ dealId, side: "B" as const, companyId: bid.companyId, contactId: bid.contactId })];

  if (mode === "mistake") {
    // The automatic note from the drop: the latest one on this company and deal.
    const [dropNote] = await db
      .select({ id: notes.id })
      .from(notes)
      .where(and(eq(notes.companyId, bid.companyId), eq(notes.dealId, dealId), inArray(notes.subject, DROP_NOTE_SUBJECTS)))
      .orderBy(desc(notes.createdAt))
      .limit(1);
    await db.batch([
      restoreBid,
      restoreStage,
      ...restoreBuyer,
      ...(lastDrop ? [db.delete(bidEvents).where(eq(bidEvents.id, lastDrop.id))] : []),
      ...(dropNote ? [db.delete(notes).where(eq(notes.id, dropNote.id))] : []),
    ]);
    return { ok: true };
  }

  const date = when ?? today();
  await db.batch([
    restoreBid,
    restoreStage,
    ...restoreBuyer,
    db.insert(bidEvents).values({ bidId, dealId, kind: "Re-awarded", eventDate: date, note, createdById: by.userId }),
    db.insert(notes).values({
      companyId: bid.companyId,
      dealId,
      contactId: bid.contactId,
      authorId: by.authorContactId,
      enteredById: by.userId,
      source: "Internal",
      subject: "Awarded bid re-awarded",
      body: `Re-awarded after being dropped (${mdY(date)}): ${note ?? ""}`,
      createdById: by.userId,
      lastModifiedById: by.userId,
    }),
  ]);
  return { ok: true };
}

/** Takes the award off a bid. The buyer on side B and the sale price are left as they are. */
export async function unawardBid(dealId: string, bidId: string, byId: string) {
  await db.batch([
    db
      .update(bids)
      .set({ isAwarded: false, awardedAmount: null, retradedAmount: null, lastModifiedAt: new Date(), lastModifiedById: byId })
      .where(and(eq(bids.id, bidId), eq(bids.dealId, dealId))),
    db.insert(bidEvents).values({ bidId, dealId, kind: "Award removed", eventDate: today(), createdById: byId }),
    touch(dealId, byId),
  ]);
}
