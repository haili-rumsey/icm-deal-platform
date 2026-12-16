"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/auth";
import { BID_ROUNDS } from "@/domain/options";
import { bool, dec, int, oneOf, str } from "@/lib/form";
import { assertCanEdit } from "@/server/deals";
import {
  awardBid,
  createBid,
  deleteBid,
  markDropped,
  reAwardBid,
  recordRetrade,
  unawardBid,
  updateBid,
  type AwardResult,
  type BidInput,
} from "@/server/bids";
import { createCompany } from "@/server/companies";
import { contactIdForEmail, createContact, icmTeamOptions } from "@/server/contacts";

export type BidFormState = { message: string | null; saved?: number };

/** A company or contact created from inside the bid form: an error, or the new record to select. */
export type QuickCreateState = { message: string } | { created: { id: string; name: string } } | null;

/** Bid form: the bidder isn't in the system yet — create the company (nothing is added to the deal until the bid is saved). */
export async function createBidCompanyAction(dealId: string, _prev: QuickCreateState, fd: FormData): Promise<QuickCreateState> {
  const user = await editor(dealId);
  const name = str(fd, "name");
  const website = str(fd, "website");
  const noWebsite = bool(fd, "noWebsite");
  if (!name) return { message: "Enter the company name." };
  if (!website && !noWebsite) return { message: "Enter a website, or tick “No website”." };
  const id = await createCompany({ name, website, noWebsite, types: [], investmentStrategies: [], notes: null }, user.id);
  revalidatePath("/companies");
  return { created: { id, name } };
}

/** Bid form: the contact isn't in the system yet — create them at the chosen company. */
export async function createBidContactAction(
  dealId: string,
  companyId: string,
  _prev: QuickCreateState,
  fd: FormData,
): Promise<QuickCreateState> {
  const user = await editor(dealId);
  const firstName = str(fd, "firstName");
  const lastName = str(fd, "lastName") ?? "";
  const email = str(fd, "email");
  const noEmail = bool(fd, "noEmail");
  if (!firstName) return { message: "Enter at least a first name." };
  if (!email && !noEmail) return { message: "Enter an email, or tick “No email”." };
  const id = await createContact(
    { companyId, firstName, lastName, title: str(fd, "title"), email, noEmail, phone: null, notes: null },
    user.id,
  );
  revalidatePath("/contacts");
  return { created: { id, name: `${firstName} ${lastName}`.trim() } };
}

async function editor(dealId: string) {
  const user = await requireUser();
  await assertCanEdit(dealId, user);
  return user;
}

function refresh(dealId: string) {
  revalidatePath(`/deals/${dealId}`);
  revalidatePath("/search");
}

function parse(fd: FormData): BidInput | string {
  const companyId = str(fd, "companyId");
  if (!companyId) return "Pick the bidder's company.";
  return {
    companyId,
    contactId: str(fd, "contactId"),
    bidRound: oneOf(fd, "bidRound", BID_ROUNDS),
    bidAmount: dec(fd, "bidAmount"),
    bidDate: str(fd, "bidDate"),
    isVerbal: bool(fd, "isVerbal"),
    toured: bool(fd, "toured"),
    ddPeriodDays: int(fd, "ddPeriodDays"),
    closingPeriodDays: int(fd, "closingPeriodDays"),
    initialEm: dec(fd, "initialEm"),
    additionalEm: dec(fd, "additionalEm"),
    debtNotes: str(fd, "debtNotes"),
    notes: str(fd, "notes"),
  };
}

/** Adds a bid (bidId null) or saves changes to one. */
export async function saveBidAction(dealId: string, bidId: string | null, prev: BidFormState, fd: FormData): Promise<BidFormState> {
  const user = await editor(dealId);
  const input = parse(fd);
  if (typeof input === "string") return { message: input, saved: prev.saved };
  if (bidId) await updateBid(dealId, bidId, input, user.id);
  else await createBid(dealId, input, user.id);
  refresh(dealId);
  return { message: null, saved: (prev.saved ?? 0) + 1 };
}

export async function deleteBidAction(dealId: string, bidId: string) {
  const user = await editor(dealId);
  await deleteBid(dealId, bidId, user.id);
  refresh(dealId);
}

export async function awardBidAction(dealId: string, bidId: string, price: "ask" | "replace" | "keep"): Promise<AwardResult> {
  const user = await editor(dealId);
  const result = await awardBid(dealId, bidId, price === "replace" || price === "keep" ? price : "ask", user.id);
  if (result.ok) {
    refresh(dealId);
    revalidatePath("/reports", "layout");
  }
  return result;
}

/** Who to credit on an automatic company note: the signed-in user, if they're on the ICM roster. */
async function noteAuthor(email: string) {
  const contactId = await contactIdForEmail(email);
  const roster = contactId ? await icmTeamOptions() : [];
  return contactId && roster.some((r) => r.id === contactId) ? contactId : null;
}

/** Marks the awarded bid dropped (was "fell out"). The note is required (PRD §1 Bid). */
export async function droppedAction(dealId: string, bidId: string, _prev: BidFormState, fd: FormData): Promise<BidFormState> {
  const user = await editor(dealId);
  const note = str(fd, "fellOutNote");
  if (!note) return { message: "A note is required when a bid drops — say what happened." };
  await markDropped(dealId, bidId, str(fd, "fellOutDate"), note, { userId: user.id, authorContactId: await noteAuthor(user.email) });
  refresh(dealId);
  revalidatePath("/reports", "layout");
  revalidatePath("/notes");
  return { message: null, saved: 1 };
}

/** A retrade on the awarded bid; the deal's sale price follows automatically (Haili, 2026-12-16). */
export async function retradeAction(dealId: string, bidId: string, _prev: BidFormState, fd: FormData): Promise<BidFormState> {
  const user = await editor(dealId);
  const price = dec(fd, "retradePrice");
  if (!price) return { message: "Enter the new price." };
  await recordRetrade(dealId, bidId, price, str(fd, "retradeDate"), str(fd, "retradeNote"), user.id);
  refresh(dealId);
  revalidatePath("/reports", "layout");
  return { message: null, saved: 1 };
}

/** Re-awards a dropped bid: by mistake (erase the drop) or dropped-then-came-back (note required). */
export async function reAwardAction(dealId: string, bidId: string, _prev: BidFormState, fd: FormData): Promise<BidFormState> {
  const user = await editor(dealId);
  const mode = str(fd, "reason");
  if (mode !== "mistake" && mode !== "comeback") return { message: "Choose why you're re-awarding it." };
  const note = str(fd, "reAwardNote");
  if (mode === "comeback" && !note) return { message: "Add a note on why it came back." };
  const result = await reAwardBid(dealId, bidId, mode, str(fd, "reAwardDate"), note, {
    userId: user.id,
    authorContactId: await noteAuthor(user.email),
  });
  if (!result.ok) return { message: result.message };
  refresh(dealId);
  revalidatePath("/reports", "layout");
  revalidatePath("/notes");
  return { message: null, saved: 1 };
}

export async function unawardBidAction(dealId: string, bidId: string) {
  const user = await editor(dealId);
  await unawardBid(dealId, bidId, user.id);
  refresh(dealId);
}
