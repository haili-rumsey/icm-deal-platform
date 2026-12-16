import {
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  BID_ROUNDS,
  BUILDING_CLASSES,
  CATEGORIES,
  COMPANY_TYPES,
  CONFIGURATIONS,
  DEAL_SUBTYPES,
  DEAL_TYPES,
  LOCATIONS,
  NOTE_SOURCES,
  OPPORTUNITY_TYPES,
  PITCH_STATUSES,
  REPRESENTED,
  SIDES,
  SPRINKLER_TYPES,
  STAGES,
  TEAM_ROLES,
  TENANCY,
  type Stage,
} from "@/domain/options";
import { users } from "./auth";
import { submarkets } from "./geography";

// ---- Enums (values come from src/domain/options.ts) ----
export const categoryEnum = pgEnum("category", CATEGORIES);
export const dealTypeEnum = pgEnum("deal_type", DEAL_TYPES);
export const dealSubtypeEnum = pgEnum("deal_subtype", DEAL_SUBTYPES);
export const opportunityTypeEnum = pgEnum("opportunity_type", OPPORTUNITY_TYPES);
export const representedEnum = pgEnum("represented", REPRESENTED);
export const tenancyEnum = pgEnum("tenancy", TENANCY);
export const buildingClassEnum = pgEnum("building_class", BUILDING_CLASSES);
export const configurationEnum = pgEnum("configuration", CONFIGURATIONS);
export const sprinklerTypeEnum = pgEnum("sprinkler_type", SPRINKLER_TYPES);
export const companyTypeEnum = pgEnum("company_type", COMPANY_TYPES);
export const teamRoleEnum = pgEnum("team_role", TEAM_ROLES);
export const sideEnum = pgEnum("side", SIDES);
export const locationEnum = pgEnum("location", LOCATIONS);
export const stageEnum = pgEnum("stage", STAGES);
export const pitchStatusEnum = pgEnum("pitch_status", PITCH_STATUSES);

const stamp = (name: string) => timestamp(name, { mode: "date", withTimezone: true });
const money = (name: string) => numeric(name, { precision: 16, scale: 2 });
/** Percentages stored as written, e.g. 5.25 for 5.25%. */
const pct = (name: string) => numeric(name, { precision: 7, scale: 4 });

/** created / last modified, on every entity. */
const tracking = () => ({
  createdAt: stamp("created_at").notNull().defaultNow(),
  createdById: text("created_by_id").references(() => users.id),
  lastModifiedAt: stamp("last_modified_at").notNull().defaultNow(),
  lastModifiedById: text("last_modified_by_id").references(() => users.id),
  // Archive is reversible housekeeping; archived records drop out of lists and pickers.
  archivedAt: stamp("archived_at"),
});

// ---- Company ----
export const companies = pgTable(
  "companies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Institutional owner's real name, never the holding LP/LLC.
    name: text("name").notNull(),
    website: text("website"),
    // Normalized domain (e.g. "blackstone.com") — the duplicate key used in 1.3.
    websiteDomain: text("website_domain"),
    // Explicit "no website" override; flags the record for cleanup.
    noWebsite: boolean("no_website").notNull().default(false),
    types: companyTypeEnum("types").array().notNull().default(sql`'{}'`),
    investmentStrategies: opportunityTypeEnum("investment_strategies").array().notNull().default(sql`'{}'`),
    notes: text("notes"),
    // Companies the system itself relies on: 'stream' and 'private_investors'.
    systemKey: text("system_key").unique(),
    ...tracking(),
  },
  (t) => [index("companies_name_idx").on(t.name), index("companies_domain_idx").on(t.websiteDomain)],
);

// ---- Contact ----
export const contacts = pgTable(
  "contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    title: text("title"),
    // Lowercased. The duplicate key used in 1.3, and how a user is matched to their contact.
    email: text("email"),
    noEmail: boolean("no_email").notNull().default(false),
    phone: text("phone"),
    // On the ICM team roster (admin "ICM team" screen) — the deal team dropdown's source.
    // Independent of app access: some team members never sign in.
    isIcmTeam: boolean("is_icm_team").notNull().default(false),
    // Office (Dallas / Houston) for ICM team members.
    location: locationEnum("location"),
    notes: text("notes"),
    ...tracking(),
  },
  (t) => [
    index("contacts_company_idx").on(t.companyId),
    index("contacts_email_idx").on(t.email),
    index("contacts_name_idx").on(t.lastName, t.firstName),
  ],
);

// ---- Property ----
export const properties = pgTable(
  "properties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Optional name, e.g. "Semicon Business Park I" or "NW 1". Not part of duplicate matching.
    name: text("name"),
    address: text("address"),
    city: text("city"),
    state: text("state"),
    zip: text("zip"),
    county: text("county"),
    // Picked from the market's list for this city (see geography.ts).
    submarketId: uuid("submarket_id").references(() => submarkets.id),
    buildingDesignation: text("building_designation"),
    // Matching attribute only — Google reissues these, so never a key.
    googlePlaceId: text("google_place_id"),
    lat: numeric("lat", { precision: 10, scale: 7 }),
    lng: numeric("lng", { precision: 10, scale: 7 }),
    // False when saved without a Google match; flagged for cleanup.
    addressVerified: boolean("address_verified").notNull().default(false),
    // Pin dragged into place by hand (Adjust pin). Kept over later Google lookups, and
    // takes an unmatched property off the Needs cleanup report (Haili, 1.6).
    pinManual: boolean("pin_manual").notNull().default(false),
    buildingSf: integer("building_sf"),
    acreage: numeric("acreage", { precision: 12, scale: 3 }),
    occupancyPct: numeric("occupancy_pct", { precision: 5, scale: 2 }),
    tenancy: tenancyEnum("tenancy"),
    buildingClass: buildingClassEnum("building_class"),
    yearBuilt: integer("year_built"),
    clearHeightFt: numeric("clear_height_ft", { precision: 6, scale: 2 }),
    configuration: configurationEnum("configuration"),
    dockDoors: integer("dock_doors"),
    officeFinishSf: integer("office_finish_sf"),
    sprinklerType: sprinklerTypeEnum("sprinkler_type"),
    ...tracking(),
  },
  (t) => [index("properties_place_idx").on(t.googlePlaceId), index("properties_city_idx").on(t.state, t.city)],
);

/** Current owner(s). More than one on a JV. Auto-updated on close from 1.4. */
export const propertyOwners = pgTable(
  "property_owners",
  {
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id),
  },
  (t) => [primaryKey({ columns: [t.propertyId, t.companyId] })],
);

// ---- Deal ----
export const deals = pgTable(
  "deals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Convention: "Client Name-Deal Name".
    dealName: text("deal_name").notNull(),
    reappsId: text("reapps_id"),
    category: categoryEnum("category"),
    dealType: dealTypeEnum("deal_type"),
    dealSubtype: dealSubtypeEnum("deal_subtype"),
    opportunityType: opportunityTypeEnum("opportunity_type"),
    represented: representedEnum("represented"),
    // IOS desk (sales and leases). Marks the desk, not the asset type.
    isIos: boolean("is_ios").notNull().default(false),
    directAward: boolean("direct_award").notNull().default(false),
    // Stream employee who sent the business — a contact at Stream Realty Partners.
    referralContactId: uuid("referral_contact_id").references(() => contacts.id),
    closingNotes: text("closing_notes"),

    // ---- Stage and dates (PRD §1, §3). Dates overwrite; there is no date history. ----
    stage: stageEnum("stage").$type<Stage>().notNull().default("BOV 1"),
    // Furthest point reached on BOV 1 → Closed, kept when a deal goes to Track or Dead/Lost.
    furthestStage: stageEnum("furthest_stage").$type<Stage>(),
    // Why a deal died (asked, optionally, on the move into Dead). Lost uses lost_note.
    deadNote: text("dead_note"),
    // When the proposal is due (BOV 1); pitch_date is when it was delivered.
    pitchDueDate: date("pitch_due_date"),
    pitchDate: date("pitch_date"),
    pitchStatus: pitchStatusEnum("pitch_status"),
    lostToCompanyId: uuid("lost_to_company_id").references(() => companies.id),
    lostNote: text("lost_note"),
    wonDate: date("won_date"),
    launchDate: date("launch_date"),
    callForOffersDate: date("call_for_offers_date"),
    awardedDate: date("awarded_date"),
    ddExpirationDate: date("dd_expiration_date"),
    closeDate: date("close_date"),
    // When to revisit a Track deal (asked on the move into Track).
    followUpDate: date("follow_up_date"),

    // ---- Three independent financial blocks. They never overwrite each other. ----
    // BOV — overwritten in place on repricing.
    bovPriceLow: money("bov_price_low"),
    bovPriceMid: money("bov_price_mid"),
    bovPriceHigh: money("bov_price_high"),
    // Year 1 cap columns are kept but hidden from the form (Haili, 2026-11-03); ULIRR, LIRR,
    // exit cap and hold period were dropped in migration 0019.
    bovYear1Cap: pct("bov_year1_cap"),
    // OM / Guidance — guidance_price is internal only, never in client-facing output.
    guidancePrice: money("guidance_price"),
    omYear1Cap: pct("om_year1_cap"),
    // Closed — as transacted.
    closedPrice: money("closed_price"),
    closedYear1Cap: pct("closed_year1_cap"),
    priceNotes: text("price_notes"),

    // ---- Headline figures for non-sale deal types (PRD §2). ----
    totalCapitalization: money("total_capitalization"),
    loanAmount: money("loan_amount"),
    interestRate: pct("interest_rate"),
    loanTermYears: numeric("loan_term_years", { precision: 5, scale: 2 }),
    ltv: pct("ltv"),
    totalLeaseConsideration: money("total_lease_consideration"),

    // ---- Fee — mirrors accounting. ----
    totalCommission: money("total_commission"),
    outsideCommission: money("outside_commission"),
    outsideCommissionNote: text("outside_commission_note"),
    // Defaults to total − outside; once typed over, the typed figure is kept.
    inHouseGross: money("in_house_gross"),
    inHouseGrossManual: boolean("in_house_gross_manual").notNull().default(false),
    feeRate: pct("fee_rate"),
    // Why the fee % is what it is (e.g. reduced at award) — builds a fee history across deals.
    feeNotes: text("fee_notes"),

    ...tracking(),
  },
  (t) => [index("deals_name_idx").on(t.dealName), index("deals_stage_idx").on(t.stage)],
);

export const dealProperties = pgTable(
  "deal_properties",
  {
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id),
  },
  (t) => [primaryKey({ columns: [t.dealId, t.propertyId] }), index("deal_properties_property_idx").on(t.propertyId)],
);

/** A company (and optionally one of its contacts) on side A or B. Several per side for JVs. */
export const dealParties = pgTable(
  "deal_parties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    side: sideEnum("side").notNull(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id),
    contactId: uuid("contact_id").references(() => contacts.id),
  },
  (t) => [index("deal_parties_deal_idx").on(t.dealId), index("deal_parties_company_idx").on(t.companyId)],
);

/**
 * Related deals (Break out / Combine, approved 2026-10-14, built after 1.6 sign-off).
 * "Broken out": from = the original portfolio deal, to = the new single-property deal.
 * "Combined": from = the deal folded in (now Dead), to = the deal that took it over.
 */
export const dealLinkKindEnum = pgEnum("deal_link_kind", ["Broken out", "Combined"]);

export const dealLinks = pgTable(
  "deal_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: dealLinkKindEnum("kind").notNull(),
    fromDealId: uuid("from_deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    toDealId: uuid("to_deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    createdById: text("created_by_id").references(() => users.id),
  },
  (t) => [index("deal_links_from_idx").on(t.fromDealId), index("deal_links_to_idx").on(t.toDealId)],
);

/**
 * Bids and LOIs (PRD §1, milestone 2.1). Attach to the company, not the contact, so the record
 * survives a contact changing firms. One row per bidder per round. Bid $/SF is calculated from
 * the deal's total SF, never stored. Fell-out handling (fell_out, date, required note) comes
 * with 2.2 (Haili, 2026-11-09).
 */
export const bidRoundEnum = pgEnum("bid_round", BID_ROUNDS);

export const bids = pgTable(
  "bids",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id),
    contactId: uuid("contact_id").references(() => contacts.id),
    bidRound: bidRoundEnum("bid_round"),
    bidAmount: money("bid_amount"),
    bidDate: date("bid_date"),
    // Checked = verbal offer; unchecked = formal LOI (Haili, 2026-11-09).
    isVerbal: boolean("is_verbal").notNull().default(false),
    // The bidder toured the project (Haili, 2026-11-09).
    toured: boolean("toured").notNull().default(false),
    // The winning bid — this is what identifies the buyer. At most one per deal that hasn't fallen out.
    isAwarded: boolean("is_awarded").notNull().default(false),
    // An awarded bid that failed before closing (2.2). It stays awarded so the history shows who
    // won first; a second bid can then be awarded. The note is required.
    fellOut: boolean("fell_out").notNull().default(false),
    fellOutDate: date("fell_out_date"),
    fellOutNote: text("fell_out_note"),
    // The price the deal was awarded at (the offer when it was awarded) and the latest retraded
    // price (Haili, 2026-12-16). Each award, drop, re-award and retrade is also kept in bid_events.
    awardedAmount: money("awarded_amount"),
    retradedAmount: money("retraded_amount"),
    ddPeriodDays: integer("dd_period_days"),
    closingPeriodDays: integer("closing_period_days"),
    initialEm: money("initial_em"),
    additionalEm: money("additional_em"),
    debtNotes: text("debt_notes"),
    // Comments — including which buildings, when an offer covers only part of a portfolio.
    notes: text("notes"),
    ...tracking(),
  },
  (t) => [
    index("bids_deal_idx").on(t.dealId),
    index("bids_company_idx").on(t.companyId),
    uniqueIndex("bids_one_awarded_idx").on(t.dealId).where(sql`${t.isAwarded} and not ${t.fellOut}`),
  ],
);

/**
 * A bid's history (Haili, 2026-12-16): Awarded, Dropped, Re-awarded, Retraded, Award removed —
 * each with its date, price (award/retrade) and note, for reporting. A drop also keeps the
 * deal's stage at the time, so a re-award can put the deal back. A drop marked "by mistake" is
 * deleted outright, so it's never counted.
 */
export const BID_EVENT_KINDS = ["Awarded", "Dropped", "Re-awarded", "Retraded", "Award removed"] as const;
export type BidEventKind = (typeof BID_EVENT_KINDS)[number];

export const bidEvents = pgTable(
  "bid_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bidId: uuid("bid_id")
      .notNull()
      .references(() => bids.id, { onDelete: "cascade" }),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    kind: text("kind").$type<BidEventKind>().notNull(),
    eventDate: date("event_date").notNull(),
    amount: money("amount"),
    note: text("note"),
    stageBefore: text("stage_before"),
    createdAt: stamp("created_at").notNull().defaultNow(),
    createdById: text("created_by_id").references(() => users.id),
  },
  (t) => [index("bid_events_bid_idx").on(t.bidId), index("bid_events_deal_idx").on(t.dealId)],
);

/**
 * Notes (PRD §5, milestone 2.2). They belong to the company — relationships outlive deals —
 * with an optional deal tag (also shown on the deal) and contact. The author is an ICM team
 * member (Haili, 2026-11-10); entered-by is whoever typed it, so a note logged on someone's
 * behalf shows "Seth Koschak · entered by Haili Rumsey".
 */
export const noteSourceEnum = pgEnum("note_source", NOTE_SOURCES);

export const notes = pgTable(
  "notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id),
    dealId: uuid("deal_id").references(() => deals.id, { onDelete: "set null" }),
    contactId: uuid("contact_id").references(() => contacts.id),
    authorId: uuid("author_id").references(() => contacts.id),
    enteredById: text("entered_by_id").references(() => users.id),
    loggedAt: stamp("logged_at").notNull().defaultNow(),
    source: noteSourceEnum("source"),
    // Short subject line shown in the notes table (Haili, 2026-11-10).
    subject: text("subject"),
    body: text("body").notNull(),
    ...tracking(),
  },
  (t) => [
    index("notes_company_idx").on(t.companyId),
    index("notes_deal_idx").on(t.dealId),
    index("notes_contact_idx").on(t.contactId),
    index("notes_author_idx").on(t.authorId),
  ],
);

/** The single record of who is on a deal. One row per person; several roles allowed. */
export const dealTeam = pgTable(
  "deal_team",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id),
    roles: teamRoleEnum("roles").array().notNull().default(sql`'{}'`),
    isLeadBroker: boolean("is_lead_broker").notNull().default(false),
    isLeadAnalyst: boolean("is_lead_analyst").notNull().default(false),
  },
  (t) => [
    uniqueIndex("deal_team_person_idx").on(t.dealId, t.contactId),
    // One lead analyst per deal.
    uniqueIndex("deal_team_lead_analyst_idx").on(t.dealId).where(sql`${t.isLeadAnalyst}`),
    index("deal_team_contact_idx").on(t.contactId),
  ],
);
