"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useConfirm } from "@/components/confirm-dialog";
import { DataGrid, type Column, type Row } from "@/components/data-grid";
import { Checkbox, Grid, MoneyInput, NumberField, Section, Select, TextArea, TextInput, inputCls } from "@/components/fields";
import { OverrideField } from "@/components/override-field";
import { PendingButton } from "@/components/pending-button";
import { SearchSelect, type Option } from "@/components/search-select";
import { BID_ROUNDS } from "@/domain/options";
import { formatMoney, formatPsf, pricePerSf } from "@/domain/stages";
import type { ListLayout } from "@/server/list-layouts";
import type { BidRow } from "@/server/bids";
import { checkCompanyWebsite, checkContactEmail } from "../../duplicate-actions";
import {
  awardBidAction,
  createBidCompanyAction,
  createBidContactAction,
  deleteBidAction,
  droppedAction,
  reAwardAction,
  retradeAction,
  saveBidAction,
  unawardBidAction,
  type BidFormState,
  type QuickCreateState,
} from "../bid-actions";

const smallBtn = "rounded-sm border border-navy px-3 py-1.5 text-sm font-semibold text-navy hover:bg-hover disabled:opacity-50";
const quietBtn = "rounded-sm border border-gray px-3 py-1.5 text-sm text-gray-dark hover:bg-hover disabled:opacity-50";

const num = (v: string | null) => (v === null ? null : Number(v));
const day = (iso: string | null) => {
  if (!iso) return null;
  const [y, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}/${y}`;
};
const days = (n: number | null) => (n === null ? null : `${n} days`);

// Row colours, explained in the key above the matrix (Haili, 2026-11-10). Awarded wins over verbal.
const AWARDED_ROW = "bg-blue/20";
const VERBAL_ROW = "bg-gray-light";
// An awarded bid that dropped (2.2; was "fell out"): kept in the matrix, struck through.
const FELL_OUT_ROW = "text-muted line-through";

const COLUMNS: Column[] = [
  { key: "bidder", label: "Bidder" },
  { key: "contact", label: "Contact" },
  { key: "round", label: "Round", sortKey: "roundOrder", type: "number" },
  { key: "amountLabel", label: "Offer", sortKey: "amount", type: "money" },
  // Retrades (Haili, 2026-12-16): the awarded-at price is crossed out once the buyer retrades.
  { key: "awardedAtLabel", label: "Awarded at", sortKey: "awardedAt", type: "money", strikeKey: "retraded" },
  { key: "retradedLabel", label: "Retraded to", sortKey: "retradedTo", type: "money" },
  { key: "status", label: "Status" },
  { key: "psfLabel", label: "Price / SF", sortKey: "psf", type: "money" },
  { key: "offerType", label: "Verbal / LOI" },
  { key: "toured", label: "Toured" },
  { key: "initialEmLabel", label: "Initial EM", sortKey: "initialEm", type: "money" },
  { key: "additionalEmLabel", label: "Additional EM", sortKey: "additionalEm", type: "money", defaultHidden: true },
  { key: "ddLabel", label: "DD period", sortKey: "dd", type: "number" },
  { key: "closingLabel", label: "Closing period", sortKey: "closing", type: "number" },
  { key: "bidDateLabel", label: "Bid date", sortKey: "bidDate", type: "date" },
  { key: "notes", label: "Comments" },
  { key: "debtNotes", label: "Debt notes", defaultHidden: true },
  { key: "fellOutLabel", label: "Dropped", sortKey: "fellOutDate", type: "date", defaultHidden: true },
  { key: "fellOutNote", label: "Drop note", defaultHidden: true },
];

/**
 * The deal's bids (milestone 2.1): the bid matrix — one row per bidder per round, sortable and
 * filterable like every list — plus the form to add or edit a bid and award it. Click a row
 * to edit that bid.
 */
export function BidsSection({
  dealId,
  bids,
  totalSf,
  companies,
  contacts,
  savedColumns,
  locked,
  round,
}: {
  dealId: string;
  /** The round picked in the matrix's dropdown ("all" or a round name), from the page address. */
  round?: string;
  bids: BidRow[];
  totalSf: number;
  companies: Option[];
  contacts: { id: string; name: string; companyId: string }[];
  savedColumns: ListLayout | null;
  locked?: boolean;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  // Bumped after each save so the "Add a bid" form starts empty again.
  const [formRound, setFormRound] = useState(0);
  const editing = bids.find((b) => b.id === editingId) ?? null;
  const closeForm = () => {
    setEditingId(null);
    setFormRound((n) => n + 1);
  };

  const rows: Row[] = bids.map((b) => {
    const amount = num(b.bidAmount);
    const psf = pricePerSf(amount, totalSf);
    // Awards made before retrades were tracked have no saved "awarded at" — show the offer.
    const awardedAt = b.isAwarded ? num(b.awardedAmount ?? b.bidAmount) : null;
    const retradedTo = b.isAwarded ? num(b.retradedAmount) : null;
    const status = b.fellOut
      ? `Dropped ${day(b.fellOutDate) ?? ""}`.trim()
      : b.isAwarded
        ? ["Awarded", b.reawarded ? "re-awarded" : null, retradedTo !== null ? "retraded" : null].filter(Boolean).join(" · ")
        : b.isVerbal
          ? "Verbal"
          : "LOI";
    return {
      awardedAt,
      awardedAtLabel: formatMoney(awardedAt),
      retradedTo,
      retradedLabel: formatMoney(retradedTo),
      retraded: retradedTo !== null,
      status,
      id: b.id,
      bidder: b.companyName,
      contact: b.contactName,
      round: b.bidRound,
      roundOrder: b.bidRound ? BID_ROUNDS.indexOf(b.bidRound) + 1 : null,
      amount,
      amountLabel: formatMoney(amount),
      psf,
      psfLabel: formatPsf(psf),
      offerType: b.isVerbal ? "Verbal" : "LOI",
      toured: b.toured ? "Yes" : "No",
      initialEm: num(b.initialEm),
      initialEmLabel: formatMoney(num(b.initialEm)),
      additionalEm: num(b.additionalEm),
      additionalEmLabel: formatMoney(num(b.additionalEm)),
      dd: b.ddPeriodDays,
      ddLabel: days(b.ddPeriodDays),
      closing: b.closingPeriodDays,
      closingLabel: days(b.closingPeriodDays),
      bidDate: b.bidDate,
      bidDateLabel: day(b.bidDate),
      isAwarded: b.isAwarded && !b.fellOut,
      isVerbal: b.isVerbal,
      fellOut: b.fellOut,
      fellOutDate: b.fellOutDate,
      fellOutLabel: day(b.fellOutDate),
      fellOutNote: b.fellOutNote,
      // Awarded first, then any that fell out, then latest round first (no round last), then highest offer.
      matrixOrder: b.isAwarded
        ? b.fellOut
          ? 1
          : 0
        : (b.bidRound ? BID_ROUNDS.length - BID_ROUNDS.indexOf(b.bidRound) : BID_ROUNDS.length + 1) * 1e13 - (amount ?? 0),
      roundName: b.bidRound,
      notes: b.notes,
      debtNotes: b.debtNotes,
    };
  });

  // The title dropdown picks a round (Haili, 2026-11-10). It opens on the latest round that has
  // a bid; "All rounds" shows everything. A bid with no round set shows in every view, so a
  // missing round never hides a bid.
  // Once a bid is awarded the matrix opens on All rounds instead, with the winning bid on top
  // and the rest below by round, latest round first, highest offer first (Haili, 2026-11-10).
  const rounds = BID_ROUNDS.filter((r) => bids.some((b) => b.bidRound === r));
  const latest = rounds.at(-1) ?? null;
  const awarded = bids.some((b) => b.isAwarded && !b.fellOut);
  const active = round === "all" ? "all" : rounds.find((r) => r === round) ?? (awarded ? "all" : latest ?? "all");
  const href = (r: string) => `/deals/${dealId}?tab=bids&round=${encodeURIComponent(r)}`;
  const views = [
    ...rounds.map((r) => ({ label: `Bid matrix — ${r}`, href: href(r), active: active === r })),
    { label: "Bid matrix — All rounds", href: href("all"), active: active === "all" },
  ];
  const shownRows = active === "all" ? rows : rows.filter((r) => r.roundName === active || r.roundName === null);

  return (
    <Section title={`Bids (${bids.length})`}>
      <div className="flex flex-col gap-4">
        {bids.length > 0 && (
          <>
            {/* Key for the row colours. */}
            <div className="flex flex-wrap items-center gap-5 text-sm">
              <span className="flex items-center gap-2">
                <span className={`inline-block h-4 w-6 rounded-sm border border-border ${AWARDED_ROW}`} /> Awarded bid
              </span>
              <span className="flex items-center gap-2">
                <span className={`inline-block h-4 w-6 rounded-sm border border-border ${VERBAL_ROW}`} /> Verbal offer
              </span>
              {bids.some((b) => b.fellOut) && (
                <span className="flex items-center gap-2">
                  <span className={`text-sm ${FELL_OUT_ROW}`}>Struck through</span> = awarded, then dropped
                </span>
              )}
              {bids.some((b) => b.isAwarded && b.retradedAmount !== null) && (
                <span className="flex items-center gap-2">
                  <span className="text-muted line-through">Awarded at</span> = the buyer retraded
                </span>
              )}
            </div>
            <DataGrid
              key={active}
              embedded
              views={views}
              listKey="deal-bids"
              savedColumns={savedColumns}
              columns={COLUMNS}
              rows={shownRows}
              defaultSort={awarded && active === "all" ? { key: "matrixOrder", dir: "asc" } : { key: "amount", dir: "desc" }}
              onRowClick={locked ? undefined : (r) => setEditingId(String(r.id))}
              selectedId={editingId}
              rowClass={(r) => (r.fellOut ? FELL_OUT_ROW : r.isAwarded ? AWARDED_ROW : r.isVerbal ? VERBAL_ROW : undefined)}
              emptyText="No bids in this round."
            />
          </>
        )}
        {bids.length === 0 && <p className="text-sm text-muted">No bids yet.</p>}
        {!locked && (
          <BidForm
            key={editing?.id ?? `new-${formRound}`}
            dealId={dealId}
            bid={editing}
            defaultRound={active === "all" ? null : active}
            companies={companies}
            contacts={contacts}
            onDone={closeForm}
          />
        )}
      </div>
    </Section>
  );
}

function BidForm({
  dealId,
  bid,
  defaultRound,
  companies,
  contacts,
  onDone,
}: {
  dealId: string;
  bid: BidRow | null;
  /** A new bid starts in the round the matrix is showing. */
  defaultRound: string | null;
  companies: Option[];
  contacts: { id: string; name: string; companyId: string }[];
  onDone: () => void;
}) {
  const [state, formAction] = useActionState<BidFormState, FormData>(saveBidAction.bind(null, dealId, bid?.id ?? null), {
    message: null,
  });
  const [companyId, setCompanyId] = useState<string | null>(bid?.companyId ?? null);
  const [contactId, setContactId] = useState<string | null>(bid?.contactId ?? null);
  // Companies and contacts created from this form. They're added to the pickers here at once;
  // the page's own lists catch up on the next refresh (merged by id so nothing shows twice).
  const [createdCompanies, setCreatedCompanies] = useState<Option[]>([]);
  const [createdContacts, setCreatedContacts] = useState<{ id: string; name: string; companyId: string }[]>([]);
  const [newCompanyName, setNewCompanyName] = useState<string | null>(null);
  const [newContactName, setNewContactName] = useState<string | null>(null);
  // Bumped to rebuild a picker so it shows the record just created.
  const [pickKey, setPickKey] = useState(0);
  const allCompanies = [...companies, ...createdCompanies.filter((c) => !companies.some((o) => o.id === c.id))];
  const allContacts = [...contacts, ...createdContacts.filter((c) => !contacts.some((o) => o.id === c.id))];
  const companyContacts = allContacts.filter((c) => c.companyId === companyId);
  const companyName = allCompanies.find((c) => c.id === companyId)?.name ?? "this company";
  const [confirm, dialog] = useConfirm();
  const [busy, startBusy] = useTransition();
  // Which follow-up form is open under the bid: mark dropped, record a retrade, or re-award.
  const [panel, setPanel] = useState<"drop" | "retrade" | "reaward" | null>(null);
  const router = useRouter();
  // After a save the form closes (or, for a new bid, starts empty for the next one).
  useEffect(() => {
    if (state.saved) onDone();
  }, [state.saved, onDone]);

  async function award() {
    if (!bid) return;
    startBusy(async () => {
      const first = await awardBidAction(dealId, bid.id, "ask");
      if (!first.ok) {
        const replace = await confirm({
          title: "Replace the sale price?",
          message: `This deal's sale price is ${formatMoney(Number(first.confirmPrice.current))}. This bid is ${formatMoney(Number(first.confirmPrice.bid))}.`,
          confirmLabel: "Use the bid amount",
          cancelLabel: "Keep the current price",
        });
        await awardBidAction(dealId, bid.id, replace ? "replace" : "keep");
      }
      router.refresh();
    });
  }

  async function remove() {
    if (!bid) return;
    const ok = await confirm({
      title: "Delete this bid?",
      message: `${bid.companyName}${bid.bidRound ? ` · ${bid.bidRound}` : ""} will be removed from this deal for good.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    startBusy(async () => {
      await deleteBidAction(dealId, bid.id);
      onDone();
      router.refresh();
    });
  }

  const status = bid?.fellOut ? " (awarded, dropped)" : bid?.isAwarded ? " (awarded)" : "";

  return (
    <div className="flex flex-col gap-3">
    {/* The create panels sit outside the bid form (forms can't nest), so what's typed in the bid stays put. */}
    {newCompanyName !== null && (
      <QuickCreateCompany
        dealId={dealId}
        name={newCompanyName}
        onCancel={() => setNewCompanyName(null)}
        onCreated={(c) => {
          setCreatedCompanies((l) => [...l, c]);
          setCompanyId(c.id);
          setContactId(null);
          setNewCompanyName(null);
          setPickKey((k) => k + 1);
        }}
      />
    )}
    {newContactName !== null && companyId && (
      <QuickCreateContact
        dealId={dealId}
        companyId={companyId}
        companyName={companyName}
        name={newContactName}
        onCancel={() => setNewContactName(null)}
        onCreated={(c) => {
          setCreatedContacts((l) => [...l, { ...c, companyId }]);
          setContactId(c.id);
          setNewContactName(null);
          setPickKey((k) => k + 1);
        }}
      />
    )}
    <form action={formAction} className="flex flex-col gap-3 rounded-sm border border-dashed border-gray p-3">
      {dialog}
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">
          {bid ? `Edit bid — ${bid.companyName}${status}` : "Add a bid"}
        </p>
        {bid && (
          <button type="button" onClick={onDone} className="text-sm text-muted hover:text-foreground">
            Close
          </button>
        )}
      </div>
      <Grid>
        <SearchSelect
          key={`company-${pickKey}`}
          name="companyId"
          label="Bidder (company)"
          options={allCompanies}
          defaultId={companyId}
          onChange={(id) => {
            setCompanyId(id);
            setContactId(null);
            setNewContactName(null);
          }}
          placeholder="Search companies…"
          createLabel={(q) => `Create “${q}” as a new company`}
          onCreate={setNewCompanyName}
        />
        <SearchSelect
          key={`contact-${companyId ?? "none"}-${pickKey}`}
          name="contactId"
          label="Contact"
          options={companyContacts}
          defaultId={contactId}
          onChange={setContactId}
          placeholder={
            !companyId
              ? "Pick the company first"
              : companyContacts.length
                ? "Search this company's contacts, or type a new name…"
                : "No contacts yet — type a name to add one"
          }
          createLabel={(q) => `Create “${q}” as a new contact at ${companyName}`}
          onCreate={companyId ? setNewContactName : undefined}
        />
        <Select label="Round" name="bidRound" options={BID_ROUNDS} defaultValue={bid ? bid.bidRound : defaultRound} />
        <MoneyInput label="Offer" name="bidAmount" defaultValue={bid?.bidAmount} />
        <TextInput label="Bid date" name="bidDate" type="date" defaultValue={bid?.bidDate} />
        <div className="flex flex-wrap items-center gap-6 sm:ml-[10.25rem]">
          <Checkbox label="Verbal (unchecked = LOI)" name="isVerbal" defaultChecked={bid?.isVerbal} />
          <Checkbox label="Toured the project" name="toured" defaultChecked={bid?.toured} />
        </div>
        <MoneyInput label="Initial EM" name="initialEm" defaultValue={bid?.initialEm} />
        <MoneyInput label="Additional EM" name="additionalEm" defaultValue={bid?.additionalEm} />
        <NumberField label="DD period (days)" name="ddPeriodDays" defaultValue={bid?.ddPeriodDays} />
        <NumberField label="Closing period (days)" name="closingPeriodDays" defaultValue={bid?.closingPeriodDays} />
        <TextArea label="Comments" name="notes" defaultValue={bid?.notes} />
        <TextArea label="Debt notes" name="debtNotes" defaultValue={bid?.debtNotes} />
      </Grid>
      {state.message && <p className="text-sm text-danger">{state.message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <PendingButton className={smallBtn} pendingLabel="Saving…">
          {bid ? "Save bid" : "Add bid"}
        </PendingButton>
        {bid && !bid.isAwarded && (
          <button type="button" disabled={busy} onClick={award} className={smallBtn}>
            Award this bid
          </button>
        )}
        {bid?.isAwarded && !bid.fellOut && (
          <button type="button" disabled={busy} onClick={() => setPanel("retrade")} className={smallBtn}>
            Record retrade
          </button>
        )}
        {bid?.isAwarded && !bid.fellOut && (
          <button type="button" disabled={busy} onClick={() => setPanel("drop")} className={quietBtn}>
            Mark dropped
          </button>
        )}
        {bid?.fellOut && (
          <button type="button" disabled={busy} onClick={() => setPanel("reaward")} className={smallBtn}>
            Re-award
          </button>
        )}
        {bid?.isAwarded && !bid.fellOut && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              startBusy(async () => {
                await unawardBidAction(dealId, bid.id);
                router.refresh();
              })
            }
            className={quietBtn}
          >
            Remove award
          </button>
        )}
        {bid && (
          <button type="button" disabled={busy} onClick={remove} className="ml-auto text-sm text-muted hover:text-danger">
            Delete bid
          </button>
        )}
      </div>
      {bid && !bid.isAwarded && (
        <p className="text-xs text-muted">
          Awarding marks this bidder as the buyer: it&apos;s added to the buyer side, and the sale price fills from the offer if it&apos;s
          blank (you&apos;re asked before an existing price is replaced).
        </p>
      )}
      {bid?.fellOut && (
        <p className="text-sm">
          <span className="font-semibold">Dropped {day(bid.fellOutDate)}:</span> {bid.fellOutNote}
        </p>
      )}
      {bid && bid.history.length > 0 && <BidHistory history={bid.history} />}
    </form>
    {bid && panel === "drop" && <DroppedForm dealId={dealId} bid={bid} onCancel={() => setPanel(null)} onDone={onDone} />}
    {bid && panel === "retrade" && <RetradeForm dealId={dealId} bid={bid} onCancel={() => setPanel(null)} onDone={onDone} />}
    {bid && panel === "reaward" && <ReAwardForm dealId={dealId} bid={bid} onCancel={() => setPanel(null)} onDone={onDone} />}
    </div>
  );
}

/** The bid's award history (Haili, 2026-12-16): awarded, dropped, re-awarded, retraded. */
function BidHistory({ history }: { history: BidRow["history"] }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-semibold text-muted">Bid history</p>
      <table className="w-full text-sm">
        <tbody>
          {history.map((e) => (
            <tr key={e.id} className="border-t border-border">
              <td className="w-24 py-1.5 pr-3 text-muted">{day(e.eventDate)}</td>
              <td className="w-32 py-1.5 pr-3">{e.kind}</td>
              <td className="w-36 py-1.5 pr-3 tabular-nums">{formatMoney(num(e.amount))}</td>
              <td className="py-1.5">{e.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const createBox = "flex flex-col gap-3 rounded-sm border border-navy/40 bg-gray-light/50 p-3";

/** Calls `onCreated` once when the create action returns the new record. */
function useCreated(state: QuickCreateState, onCreated: (r: { id: string; name: string }) => void) {
  const done = useRef(false);
  useEffect(() => {
    if (state && "created" in state && !done.current) {
      done.current = true;
      onCreated(state.created);
    }
  });
}

/** The bidder isn't in the system: create the company here, then it's picked for this bid. */
function QuickCreateCompany({
  dealId,
  name,
  onCancel,
  onCreated,
}: {
  dealId: string;
  name: string;
  onCancel: () => void;
  onCreated: (c: { id: string; name: string }) => void;
}) {
  const [state, formAction, pending] = useActionState<QuickCreateState, FormData>(createBidCompanyAction.bind(null, dealId), null);
  const ref = useRef<HTMLFormElement>(null);
  // Braces matter: newer Chrome returns a promise from scrollIntoView, and React would try to
  // run a returned value as the clean-up when the panel closes — that crashed the page.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  useCreated(state, onCreated);
  return (
    <form ref={ref} action={formAction} className={createBox}>
      <p className="text-sm font-semibold">New company (the bidder)</p>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted">Name</span>
        <input name="name" defaultValue={name} required className={inputCls} />
        <span className="text-xs text-muted">The institutional owner&apos;s real name, never the LP or LLC.</span>
      </label>
      <OverrideField
        label="Website"
        name="website"
        overrideName="noWebsite"
        overrideLabel="No website (flags for cleanup)"
        placeholder="blackstone.com"
        duplicateCheck={checkCompanyWebsite.bind(null, null)}
        duplicateTitle="Already in the system — cancel and search for it above instead"
      />
      {state && "message" in state && <p className="text-sm text-danger">{state.message}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={smallBtn}>
          {pending ? "Creating…" : "Create company"}
        </button>
        <button type="button" onClick={onCancel} className="text-sm text-muted hover:text-foreground">
          Cancel
        </button>
      </div>
      <p className="text-xs text-muted">Type, strategy and contacts can be added on the company&apos;s page later. Your bid details below are kept.</p>
    </form>
  );
}

/** The contact isn't in the system: create them at the bidder's company here, then they're picked for this bid. */
function QuickCreateContact({
  dealId,
  companyId,
  companyName,
  name,
  onCancel,
  onCreated,
}: {
  dealId: string;
  companyId: string;
  companyName: string;
  name: string;
  onCancel: () => void;
  onCreated: (c: { id: string; name: string }) => void;
}) {
  const [state, formAction, pending] = useActionState<QuickCreateState, FormData>(
    createBidContactAction.bind(null, dealId, companyId),
    null,
  );
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  useCreated(state, onCreated);
  // What was typed in the picker: "Jane Smith" fills first and last name; one word is the first name.
  const [first, ...rest] = name.split(/\s+/);
  return (
    <form ref={ref} action={formAction} className={createBox}>
      <p className="text-sm font-semibold">New contact at {companyName}</p>
      <Grid>
        <TextInput label="First name" name="firstName" defaultValue={first} />
        <TextInput label="Last name" name="lastName" defaultValue={rest.join(" ")} />
        <TextInput label="Title" name="title" />
        <OverrideField
          label="Email"
          name="email"
          type="email"
          overrideName="noEmail"
          overrideLabel="No email (flags for cleanup)"
          duplicateCheck={checkContactEmail.bind(null, null)}
          duplicateTitle="Someone with this email is already in the system — cancel and search for them instead"
        />
      </Grid>
      {state && "message" in state && <p className="text-sm text-danger">{state.message}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={smallBtn}>
          {pending ? "Creating…" : "Create contact"}
        </button>
        <button type="button" onClick={onCancel} className="text-sm text-muted hover:text-foreground">
          Cancel
        </button>
      </div>
    </form>
  );
}

const todayCentral = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Chicago" });

/** Closes the form once its action reports a save. */
function useClosesOnSave(state: BidFormState, onDone: () => void) {
  useEffect(() => {
    if (state.saved) onDone();
  }, [state.saved, onDone]);
}

function FormButtons({ label, onCancel }: { label: string; onCancel: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <PendingButton className={smallBtn} pendingLabel="Saving…">
        {label}
      </PendingButton>
      <button type="button" onClick={onCancel} className="text-sm text-muted hover:text-foreground">
        Cancel
      </button>
    </div>
  );
}

/**
 * Marking the awarded bid dropped (2.2; was "fell out"). The note is required. The bid stays in
 * the matrix, its company comes off the buyer side, the deal goes back to Marketing, and the
 * note is logged on the bidder's company, tagged to this deal.
 */
function DroppedForm({ dealId, bid, onCancel, onDone }: { dealId: string; bid: BidRow; onCancel: () => void; onDone: () => void }) {
  const [state, formAction] = useActionState<BidFormState, FormData>(droppedAction.bind(null, dealId, bid.id), { message: null });
  useClosesOnSave(state, onDone);
  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-sm border border-danger/40 bg-[#fbeaea]/40 p-3">
      <p className="text-sm font-semibold">{bid.companyName}&apos;s awarded bid dropped</p>
      <p className="text-xs text-muted">
        The bid stays in the matrix, struck through. {bid.companyName} comes off the buyer side, the deal goes back to Marketing, and
        this note is logged on {bid.companyName}&apos;s notes, tagged to this deal. If it was a mistake, use Re-award to undo it.
      </p>
      <TextInput label="Date it dropped" name="fellOutDate" type="date" defaultValue={todayCentral()} />
      <TextArea label="What happened (required)" name="fellOutNote" />
      {state.message && <p className="text-sm text-danger">{state.message}</p>}
      <FormButtons label="Mark dropped" onCancel={onCancel} />
    </form>
  );
}

/** A retrade on the awarded bid. The deal's sale price changes to the new price (Haili, 2026-12-16). */
function RetradeForm({ dealId, bid, onCancel, onDone }: { dealId: string; bid: BidRow; onCancel: () => void; onDone: () => void }) {
  const [state, formAction] = useActionState<BidFormState, FormData>(retradeAction.bind(null, dealId, bid.id), { message: null });
  useClosesOnSave(state, onDone);
  const current = num(bid.retradedAmount ?? bid.awardedAmount ?? bid.bidAmount);
  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-sm border border-navy/40 bg-gray-light/50 p-3">
      <p className="text-sm font-semibold">Record a retrade — {bid.companyName}</p>
      <p className="text-xs text-muted">
        Current price: <span className="font-semibold text-foreground">{formatMoney(current) ?? "not set"}</span>. The deal&apos;s sale
        price changes to the new price; the price it was awarded at stays on the bid, crossed out.
      </p>
      <MoneyInput label="New price" name="retradePrice" />
      <TextInput label="Date" name="retradeDate" type="date" defaultValue={todayCentral()} />
      <TextArea label="What changed" name="retradeNote" />
      {state.message && <p className="text-sm text-danger">{state.message}</p>}
      <FormButtons label="Record retrade" onCancel={onCancel} />
    </form>
  );
}

/**
 * Re-awarding a dropped bid (Haili, 2026-12-16): asks whether the drop was a mistake (undone
 * completely, never counted) or the buyer came back (the drop stays on record; note required).
 */
function ReAwardForm({ dealId, bid, onCancel, onDone }: { dealId: string; bid: BidRow; onCancel: () => void; onDone: () => void }) {
  const [state, formAction] = useActionState<BidFormState, FormData>(reAwardAction.bind(null, dealId, bid.id), { message: null });
  useClosesOnSave(state, onDone);
  const [reason, setReason] = useState<"mistake" | "comeback" | null>(null);
  const option = (value: "mistake" | "comeback", title: string, detail: string) => (
    <label
      className={`flex cursor-pointer gap-3 rounded-sm border p-3 text-sm ${reason === value ? "border-blue bg-white" : "border-gray bg-white/60"}`}
    >
      <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} className="mt-1 accent-navy" />
      <span>
        <span className="font-semibold">{title}</span>
        <span className="block text-xs text-muted">{detail}</span>
      </span>
    </label>
  );
  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-sm border border-navy/40 bg-gray-light/50 p-3">
      <p className="text-sm font-semibold">Re-award {bid.companyName}?</p>
      <p className="text-xs text-muted">
        Dropped {day(bid.fellOutDate)}: &ldquo;{bid.fellOutNote}&rdquo;. Why are you re-awarding it?
      </p>
      {option(
        "mistake",
        "It was marked dropped by mistake",
        "Undo it completely — the buyer goes back, the deal returns to its earlier stage, the drop note is removed and it's never counted as a drop.",
      )}
      {option("comeback", "It was dropped, then came back", "Keep the drop on record and log the comeback — counted for reporting.")}
      {reason === "comeback" && (
        <>
          <TextInput label="Date re-awarded" name="reAwardDate" type="date" defaultValue={todayCentral()} />
          <TextArea label="Why it came back (required)" name="reAwardNote" />
        </>
      )}
      {state.message && <p className="text-sm text-danger">{state.message}</p>}
      <FormButtons label="Re-award" onCancel={onCancel} />
    </form>
  );
}
