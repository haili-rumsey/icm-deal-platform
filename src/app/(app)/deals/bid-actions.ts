"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/auth";
import { BID_ROUNDS } from "@/domain/options";
import { bool, dec, int, oneOf, str } from "@/lib/form";
import { assertCanEdit } from "@/server/deals";
import { awardBid, createBid, deleteBid, markFellOut, unawardBid, updateBid, type AwardResult, type BidInput } from "@/server/bids";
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

/** Marks the awarded bid fell out. The note is required (PRD §1 Bid). */
export async function fellOutAction(dealId: string, bidId: string, _prev: BidFormState, fd: FormData): Promise<BidFormState> {
  const user = await editor(dealId);
  const note = str(fd, "fellOutNote");
  if (!note) return { message: "A note is required when a bid falls out — say what happened." };
  const contactId = await contactIdForEmail(user.email);
  const roster = contactId ? await icmTeamOptions() : [];
  await markFellOut(dealId, bidId, str(fd, "fellOutDate"), note, {
    userId: user.id,
    authorContactId: contactId && roster.some((r) => r.id === contactId) ? contactId : null,
  });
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
