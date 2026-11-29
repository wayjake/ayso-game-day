// Reads and writes for the team money ledger. The rules are in ledger.ts
// (pure, unit tested); this file is the only place that writes ledger rows,
// and every write goes through postTxn.

import { guestStatus } from "~/utils/guests";
import crypto from "node:crypto";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  db,
  guardians,
  ledgerClaims,
  ledgerReceivedPayments,
  paymentAccounts,
  ledgerEntries,
  ledgerFunds,
  ledgerItems,
  ledgerTxns,
  players,
  teams,
  users,
  type LedgerClaim,
  type LedgerItem,
  type LedgerTxn,
} from "~/db";
import {
  KIND_LABELS,
  LedgerError,
  accountKey,
  assertBalanced,
  balances,
  overdrawn,
  paymentLines,
  reversalLines,
  statement,
  type Account,
  type AccountType,
  type ItemCategory,
  type Line,
  type Member,
  type MemberLine,
  type PaymentMethod,
  type Statement,
  type TxnKind,
} from "~/utils/ledger";
import { formatCents, sumCents, type Cents } from "~/utils/money";
import { getTeamStaff } from "~/utils/team-access.server";
import { todayISO } from "~/utils/dates";
import { parseIds } from "~/utils/ids";
import type { PayAccount } from "~/utils/payment-accounts";

// The schema repeats the enums in ledger.ts; this fails to compile if they drift apart
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const enumsMatch: [
  Same<LedgerTxn["kind"], TxnKind>,
  Same<LedgerItem["category"], ItemCategory>,
  Same<NonNullable<LedgerTxn["method"]>, PaymentMethod>,
  Same<(typeof ledgerEntries.$inferSelect)["accountType"], AccountType>,
] = [true, true, true, true];
void enumsMatch;

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Reader = typeof db | Tx;

export { LedgerError };

// ---------------------------------------------------------------------------
// Rows <-> accounts

type EntryRow = typeof ledgerEntries.$inferSelect;

function entryAccount(r: Pick<EntryRow, "accountType" | "playerId" | "userId" | "itemId" | "fundId">): Account {
  return { type: r.accountType, id: r.playerId ?? r.userId ?? r.itemId ?? r.fundId ?? null };
}

function entryRow(txnId: string, teamId: string, l: Line) {
  const { type, id } = l.account;
  return {
    txnId,
    teamId,
    accountType: type,
    cents: l.cents,
    playerId: type === "player" ? id : null,
    userId: type === "staff" ? id : null,
    itemId: type === "item" ? id : null,
    fundId: type === "fund" ? id : null,
  };
}

const ids = (lines: Line[], type: AccountType) => [...new Set(lines.filter((l) => l.account.type === type).map((l) => l.account.id!))];

// Every account a transaction touches has to belong to this team. Staff
// accounts: anyone on staff now, or anyone the team already has money with
// (so someone who left can still be paid back).
async function checkAccounts(tx: Reader, teamId: string, lines: Line[]) {
  const playerIds = ids(lines, "player");
  if (playerIds.length) {
    const found = await tx.select({ id: players.id }).from(players).where(and(eq(players.teamId, teamId), inArray(players.id, playerIds)));
    if (found.length !== playerIds.length) throw new LedgerError("That player isn't on this team");
  }
  const itemIds = ids(lines, "item");
  if (itemIds.length) {
    const found = await tx.select({ id: ledgerItems.id }).from(ledgerItems).where(and(eq(ledgerItems.teamId, teamId), inArray(ledgerItems.id, itemIds)));
    if (found.length !== itemIds.length) throw new LedgerError("That item isn't on this team");
  }
  const fundIds = ids(lines, "fund");
  if (fundIds.length) {
    const found = await tx.select({ id: ledgerFunds.id }).from(ledgerFunds).where(and(eq(ledgerFunds.teamId, teamId), inArray(ledgerFunds.id, fundIds)));
    if (found.length !== fundIds.length) throw new LedgerError("That fund isn't on this team");
  }
  const staffIds = ids(lines, "staff");
  if (staffIds.length) {
    const current = new Set((await getTeamStaff(teamId)).map((s) => s.userId));
    const missing = staffIds.filter((id) => !current.has(id));
    if (missing.length) {
      const past = await tx
        .selectDistinct({ userId: ledgerEntries.userId })
        .from(ledgerEntries)
        .where(and(eq(ledgerEntries.teamId, teamId), eq(ledgerEntries.accountType, "staff"), inArray(ledgerEntries.userId, missing)));
      if (past.length !== missing.length) throw new LedgerError("That person isn't on this team's staff");
    }
  }
}

// Current balances of the cash and fund accounts these lines touch
async function heldBalances(tx: Reader, teamId: string, lines: Line[]) {
  const out = new Map<string, Cents>();
  if (lines.some((l) => l.account.type === "cash")) {
    const [row] = await tx
      .select({ total: sql<number>`coalesce(sum(${ledgerEntries.cents}), 0)` })
      .from(ledgerEntries)
      .where(and(eq(ledgerEntries.teamId, teamId), eq(ledgerEntries.accountType, "cash")));
    out.set(accountKey({ type: "cash", id: null }), Number(row?.total ?? 0));
  }
  const fundIds = ids(lines, "fund");
  if (fundIds.length) {
    const rows = await tx
      .select({ fundId: ledgerEntries.fundId, total: sql<number>`coalesce(sum(${ledgerEntries.cents}), 0)` })
      .from(ledgerEntries)
      .where(and(eq(ledgerEntries.teamId, teamId), eq(ledgerEntries.accountType, "fund"), inArray(ledgerEntries.fundId, fundIds)))
      .groupBy(ledgerEntries.fundId);
    for (const r of rows) out.set(accountKey({ type: "fund", id: r.fundId }), Number(r.total));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Posting

export type PostInput = {
  teamId: string;
  kind: TxnKind;
  lines: Line[];
  createdBy: string;
  clientKey: string; // From the form, so submitting it twice posts once
  itemId?: string | null;
  fundId?: string | null;
  memo?: string | null;
  feeCents?: number | null; // A payout's service or card fee (part of the amount)
  method?: PaymentMethod | null;
  payerUserId?: string | null;
  payerName?: string | null;
  occurredOn?: string | null;
  reversesId?: string;
  claimId?: string; // Confirms this "I sent it" in the same transaction
};

export async function postTxn(input: PostInput): Promise<{ txnId: string; duplicate: boolean }> {
  const clientKey = input.clientKey.trim();
  const existing = async () => {
    const [row] = await db
      .select({ id: ledgerTxns.id })
      .from(ledgerTxns)
      .where(and(eq(ledgerTxns.teamId, input.teamId), eq(ledgerTxns.clientKey, clientKey)))
      .limit(1);
    return row ?? null;
  };

  try {
    return await db.transaction((tx) => postTxnIn(tx, input));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // Two submits raced past the check: the unique index kept one
    if (message.includes("ledger_txns.client_key") || message.includes("ledger_txns.team_id, ledger_txns.client_key")) {
      const row = await existing();
      if (row) return { txnId: row.id, duplicate: true };
    }
    if (message.includes("ledger_txns.reverses_id")) throw new LedgerError("That was already undone");
    throw e;
  }
}

// The same, inside a transaction the caller already opened (sending invoices
// posts several at once, all or nothing)
export async function postTxnIn(tx: Tx, input: PostInput): Promise<{ txnId: string; duplicate: boolean }> {
  assertBalanced(input.lines);
  const clientKey = input.clientKey.trim();
  if (!clientKey || clientKey.length > 100) throw new LedgerError("Reload the page and try again");
  const occurredOn = input.occurredOn && /^\d{4}-\d{2}-\d{2}$/.test(input.occurredOn) ? input.occurredOn : todayISO();

  const [dupe] = await tx
    .select({ id: ledgerTxns.id })
    .from(ledgerTxns)
    .where(and(eq(ledgerTxns.teamId, input.teamId), eq(ledgerTxns.clientKey, clientKey)))
    .limit(1);
  if (dupe) return { txnId: dupe.id, duplicate: true };

  await checkAccounts(tx, input.teamId, input.lines);

  // A reversal always goes through, so a mistake can be undone even after the money was spent
  if (input.kind !== "reversal") {
    const bad = overdrawn(await heldBalances(tx, input.teamId, input.lines), input.lines);
    if (bad.some((a) => a.type === "cash")) {
      throw new LedgerError("The team doesn't hold that much. If someone paid it themselves, record it as fronted by them.");
    }
    if (bad.length) throw new LedgerError("That fund doesn't have that much in it.");
  }

  if (input.claimId) {
    const claimed = await tx
      .update(ledgerClaims)
      .set({ status: "confirmed", resolvedBy: input.createdBy, resolvedAt: new Date().toISOString() })
      .where(and(eq(ledgerClaims.id, input.claimId), eq(ledgerClaims.teamId, input.teamId), eq(ledgerClaims.status, "pending")))
      .returning({ id: ledgerClaims.id });
    if (claimed.length === 0) throw new LedgerError("Someone already handled that payment");
  }

  const [txn] = await tx
    .insert(ledgerTxns)
    .values({
      teamId: input.teamId,
      kind: input.kind,
      itemId: input.itemId ?? null,
      fundId: input.fundId ?? null,
      memo: input.memo?.trim() || null,
      feeCents: input.feeCents && input.feeCents > 0 ? input.feeCents : null,
      method: input.method ?? null,
      payerUserId: input.payerUserId ?? null,
      payerName: input.payerName?.trim() || null,
      occurredOn,
      reversesId: input.reversesId ?? null,
      clientKey,
      createdBy: input.createdBy,
    })
    .returning({ id: ledgerTxns.id });

  await tx.insert(ledgerEntries).values(input.lines.map((l) => entryRow(txn.id, input.teamId, l)));
  if (input.claimId) await tx.update(ledgerClaims).set({ txnId: txn.id }).where(eq(ledgerClaims.id, input.claimId));
  return { txnId: txn.id, duplicate: false };
}

// Undoes a transaction exactly. A reversal itself can't be undone: post it again instead.
export async function reverseTxn(teamId: string, txnId: string, by: string, clientKey: string) {
  const [txn] = await db.select().from(ledgerTxns).where(and(eq(ledgerTxns.id, txnId), eq(ledgerTxns.teamId, teamId))).limit(1);
  if (!txn) throw new LedgerError("That transaction isn't on this team");
  if (txn.kind === "reversal") throw new LedgerError("An undo can't be undone. Record it again instead.");
  if (txn.kind === "charge" || txn.kind === "adjust" || txn.kind === "settle") {
    throw new LedgerError("Shares are on invoices, so they can't be undone. Change who shares the expense instead.");
  }
  const [already] = await db.select({ id: ledgerTxns.id }).from(ledgerTxns).where(eq(ledgerTxns.reversesId, txnId)).limit(1);
  if (already) throw new LedgerError("That was already undone");
  const rows = await db.select().from(ledgerEntries).where(eq(ledgerEntries.txnId, txnId));
  const lines = rows.map((r) => ({ account: entryAccount(r), cents: r.cents }));
  const result = await postTxn({
    teamId,
    kind: "reversal",
    lines: reversalLines(lines),
    createdBy: by,
    clientKey,
    itemId: txn.itemId,
    fundId: txn.fundId,
    reversesId: txn.id,
  });
  // A Venmo or Zelle payment recorded from its email goes back to Payments to confirm
  if (txn.kind === "payment") {
    await db
      .update(ledgerReceivedPayments)
      .set({ status: "pending", txnId: null, resolvedBy: null, resolvedAt: null })
      .where(and(eq(ledgerReceivedPayments.teamId, teamId), eq(ledgerReceivedPayments.txnId, txn.id)));
  }
  return result;
}

// ---------------------------------------------------------------------------
// Setup

// The short code that stands for a team in URLs (pushes link to its pages)
export async function teamCodeFor(teamId: string) {
  const [row] = await db.select({ code: teams.code }).from(teams).where(eq(teams.id, teamId)).limit(1);
  if (!row) throw new LedgerError("That team doesn't exist");
  return row.code;
}

export async function ensureDefaultFund(teamId: string) {
  const funds = await db.select().from(ledgerFunds).where(eq(ledgerFunds.teamId, teamId)).orderBy(asc(ledgerFunds.id));
  if (funds.length) return funds;
  await db.insert(ledgerFunds).values({ teamId, name: "Team fund" });
  return db.select().from(ledgerFunds).where(eq(ledgerFunds.teamId, teamId)).orderBy(asc(ledgerFunds.id));
}

// Each team's Venmo and Zelle accounts, as families see them
export async function payAccountsByTeam(teamIds: string[]): Promise<Map<string, PayAccount[]>> {
  const byTeam = new Map<string, PayAccount[]>(teamIds.map((id) => [id, []]));
  if (teamIds.length === 0) return byTeam;
  const rows = await db
    .select({ id: paymentAccounts.id, teamId: paymentAccounts.teamId, provider: paymentAccounts.provider, handle: paymentAccounts.handle, name: paymentAccounts.name })
    .from(paymentAccounts)
    .where(and(inArray(paymentAccounts.teamId, teamIds), isNull(paymentAccounts.removedAt)))
    .orderBy(asc(paymentAccounts.id));
  for (const { teamId, ...account } of rows) byTeam.get(teamId)?.push(account);
  return byTeam;
}

// A short code for the Venmo or Zelle note, so staff can match a payment to a family
// without kids' names in a feed that may be public. Same family, same team,
// same code, and nothing to store.
export function familyRefCode(teamId: string, userId: string) {
  const secret = process.env.SESSION_SECRET || "dev-secret-change-in-production";
  const digest = crypto.createHmac("sha256", secret).update(`ledger-ref:${teamId}:${userId}`).digest();
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(digest.subarray(0, 5), (b) => alphabet[b % alphabet.length]).join("");
}

// ---------------------------------------------------------------------------
// The whole team's book, for staff pages. A team's season is small (hundreds
// of transactions), so everything is worked out in memory from one read.

export type BookTxn = LedgerTxn & { lines: Line[]; reversed: boolean };

export async function loadBook(teamId: string) {
  const txns = await db.select().from(ledgerTxns).where(eq(ledgerTxns.teamId, teamId)).orderBy(asc(ledgerTxns.id));
  const rows = await db.select().from(ledgerEntries).where(eq(ledgerEntries.teamId, teamId)).orderBy(asc(ledgerEntries.id));
  const byTxn = new Map<string, Line[]>();
  for (const r of rows) {
    const list = byTxn.get(r.txnId) ?? [];
    list.push({ account: entryAccount(r), cents: r.cents });
    byTxn.set(r.txnId, list);
  }
  const reversed = new Set(txns.map((t) => t.reversesId).filter((id): id is string => id !== null));
  const book: BookTxn[] = txns.map((t) => ({ ...t, lines: byTxn.get(t.id) ?? [], reversed: reversed.has(t.id) }));
  return book;
}

export function memberLinesFromBook(book: BookTxn[], m: Member): MemberLine[] {
  return book.flatMap((t) =>
    t.lines
      .filter((l) => l.account.type === m.type && l.account.id === m.id)
      .map((l) => ({ txnId: t.id, kind: t.kind, cents: l.cents, itemId: t.itemId, reversed: t.reversed }))
  );
}

export const memberKey = (m: Member) => `${m.type}:${m.id}`;

export async function getItems(teamId: string) {
  return db.select().from(ledgerItems).where(eq(ledgerItems.teamId, teamId)).orderBy(asc(ledgerItems.dueDate), asc(ledgerItems.id));
}

export async function getItem(teamId: string, itemId: string) {
  const [item] = await db.select().from(ledgerItems).where(and(eq(ledgerItems.id, itemId), eq(ledgerItems.teamId, teamId))).limit(1);
  return item ?? null;
}

export type MemberSummary = {
  member: Member;
  name: string;
  detail: string | null; // "Staff" or jersey number
  statement: Statement;
  onTeam: boolean;
  /** A guest player, now or in the past: billed only when staff pick them (guests.ts) */
  guest: boolean;
};

export type ItemSummary = {
  item: LedgerItem;
  charged: Cents;
  collected: Cents; // paid by members plus covered by funds
  stillOwed: Cents;
  credited: Cents;
  passedOn: Cents; // money sent to whoever it's for
  returned: Cents; // money they sent back
  notPassedOn: Cents; // charged, less credits, less passed on, plus returned: what the team still owes them
  people: number;
};

// Everyone with an account: every player on the team (their family), every
// current staff member, and anyone else the team has had money with. Guest
// players are here too, past guests included, so what they owe can still be
// billed and paid after their last day.
export async function getMembers(teamId: string, book: BookTxn[]): Promise<MemberSummary[]> {
  const roster = await db
    .select({ id: players.id, name: players.name, jerseyNumber: players.jerseyNumber, guestUntil: players.guestUntil })
    .from(players)
    .where(eq(players.teamId, teamId))
    .orderBy(asc(players.name));
  const staff = await getTeamStaff(teamId);
  const today = todayISO();
  const staffIds = new Set(staff.map((s) => s.userId));
  const pastStaffIds = [
    ...new Set(book.flatMap((t) => t.lines.filter((l) => l.account.type === "staff").map((l) => l.account.id!)).filter((id) => !staffIds.has(id))),
  ];
  const pastStaff = pastStaffIds.length
    ? await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.id, pastStaffIds))
    : [];

  const summary = (member: Member, name: string, detail: string | null, onTeam: boolean, guest = false): MemberSummary => ({
    member,
    name,
    detail,
    onTeam,
    guest,
    statement: statement(memberLinesFromBook(book, member)),
  });
  const playerDetail = (p: (typeof roster)[number]) => {
    const guest = guestStatus(p.guestUntil, today);
    const parts = [p.jerseyNumber !== null ? `#${p.jerseyNumber}` : null, guest === "guest" ? "Guest" : guest === "archived" ? "Past guest" : null];
    return parts.filter(Boolean).join(" · ") || null;
  };

  return [
    ...roster.map((p) => summary({ type: "player", id: p.id }, p.name, playerDetail(p), true, Boolean(p.guestUntil))),
    ...staff.map((s) => summary({ type: "staff", id: s.userId }, s.name || s.email.split("@")[0], "Staff", true)),
    ...pastStaff.map((u) => summary({ type: "staff", id: u.id }, u.name || u.email.split("@")[0], "Former staff", false)),
  ];
}

export function summarizeItems(book: BookTxn[], items: LedgerItem[], members: MemberSummary[]): ItemSummary[] {
  return items.map((item) => {
    let passedOn = 0;
    let returned = 0;
    for (const t of book) {
      if (t.itemId !== item.id || t.reversed || t.kind === "reversal") continue;
      for (const l of t.lines) {
        if (l.account.type !== "item" || l.account.id !== item.id) continue;
        if (t.kind === "expense") passedOn += l.cents;
        if (t.kind === "vendor_refund") returned -= l.cents;
      }
    }
    let charged = 0, covered = 0, credited = 0, paid = 0, stillOwed = 0, people = 0;
    for (const m of members) {
      const s = m.statement.items.find((i) => i.itemId === item.id);
      if (!s) continue;
      if (s.charged > 0) people++;
      charged += s.charged;
      covered += s.covered;
      credited += s.credited;
      paid += s.paid;
      stillOwed += s.remaining;
    }
    return {
      item,
      charged,
      collected: paid + Math.min(covered, charged),
      stillOwed,
      credited,
      passedOn,
      returned,
      notPassedOn: charged - credited - passedOn + returned,
      people,
    };
  });
}

export function fundBalances(book: BookTxn[]) {
  const all = balances(book.flatMap((t) => t.lines));
  return {
    cash: all.get(accountKey({ type: "cash", id: null })) ?? 0,
    fund: (fundId: string) => -(all.get(accountKey({ type: "fund", id: fundId })) ?? 0),
  };
}

export async function pendingClaims(teamId: string) {
  const rows = await db
    .select({ claim: ledgerClaims, userName: users.name, userEmail: users.email })
    .from(ledgerClaims)
    .innerJoin(users, eq(ledgerClaims.userId, users.id))
    .where(and(eq(ledgerClaims.teamId, teamId), eq(ledgerClaims.status, "pending")))
    .orderBy(asc(ledgerClaims.id));
  return rows.map((r) => ({ ...r.claim, playerIds: parsePlayerIds(r.claim.playerIds), from: r.userName || r.userEmail.split("@")[0] }));
}

export function parsePlayerIds(json: string): string[] {
  try {
    const value = JSON.parse(json);
    return Array.isArray(value) ? parseIds(value) : [];
  } catch {
    return [];
  }
}

// Parent accounts linked to a player, with their Venmo note codes
export async function guardianCodes(teamId: string, playerId: string) {
  const rows = await db
    .select({ userId: users.id, name: users.name, email: users.email })
    .from(guardians)
    .innerJoin(users, eq(guardians.userId, users.id))
    .where(and(eq(guardians.playerId, playerId), eq(guardians.teamId, teamId)));
  return rows.map((r) => ({ userId: r.userId, name: r.name || r.email.split("@")[0], code: familyRefCode(teamId, r.userId) }));
}

export async function hasLedgerHistory(playerId: string) {
  const [row] = await db.select({ id: ledgerEntries.id }).from(ledgerEntries).where(eq(ledgerEntries.playerId, playerId)).limit(1);
  return Boolean(row);
}

// ---------------------------------------------------------------------------
// The family side. Reads only the entry rows on the viewer's own kids'
// accounts (never the other side of a transaction, which can carry other
// families or a fund's total), the items those rows point at, and the
// balances of funds the team shows families.

export type FamilyHistoryRow = {
  txnId: string;
  playerId: string;
  kind: TxnKind;
  cents: Cents; // + adds to what they owe
  itemName: string | null;
  fundName: string | null;
  memo: string | null;
  method: PaymentMethod | null;
  paidByYou: boolean;
  occurredOn: string;
  reversed: boolean;
};

export type FamilyTeamMoney = {
  teamId: string;
  teamName: string;
  payAccounts: PayAccount[]; // Where to send money: Venmo and Zelle, in the order staff added them
  refCode: string;
  kids: { playerId: string; name: string; statement: Statement }[];
  items: Pick<LedgerItem, "id" | "name" | "details" | "dueDate" | "refundable" | "refundableCents" | "totalCents" | "category">[];
  history: FamilyHistoryRow[];
  funds: { id: string; name: string; balance: Cents }[];
  pending: Pick<LedgerClaim, "id" | "cents" | "method" | "createdAt">[];
  owed: Cents; // what to pay: all their kids' balances together (one invoice, one number)
  dueBack: Cents;
};

export async function getFamilyMoney(userId: string, kids: { playerId: string; name: string; teamId: string; teamName: string }[]): Promise<FamilyTeamMoney[]> {
  if (kids.length === 0) return [];
  const playerIds = kids.map((k) => k.playerId);
  const rows = await db
    .select({
      txnId: ledgerTxns.id,
      teamId: ledgerEntries.teamId,
      playerId: ledgerEntries.playerId,
      cents: ledgerEntries.cents,
      kind: ledgerTxns.kind,
      itemId: ledgerTxns.itemId,
      fundId: ledgerTxns.fundId,
      memo: ledgerTxns.memo,
      method: ledgerTxns.method,
      payerUserId: ledgerTxns.payerUserId,
      occurredOn: ledgerTxns.occurredOn,
    })
    .from(ledgerEntries)
    .innerJoin(ledgerTxns, eq(ledgerEntries.txnId, ledgerTxns.id))
    .where(and(eq(ledgerEntries.accountType, "player"), inArray(ledgerEntries.playerId, playerIds)))
    .orderBy(asc(ledgerTxns.id));

  const txnIds = [...new Set(rows.map((r) => r.txnId))];
  const reversed = new Set(
    txnIds.length
      ? (await db.select({ id: ledgerTxns.reversesId }).from(ledgerTxns).where(inArray(ledgerTxns.reversesId, txnIds))).map((r) => r.id!)
      : []
  );
  const itemIds = [...new Set(rows.map((r) => r.itemId).filter((id): id is string => id !== null))];
  const items = itemIds.length ? await db.select().from(ledgerItems).where(inArray(ledgerItems.id, itemIds)) : [];
  const itemById = new Map(items.map((i) => [i.id, i]));

  const teamIds = [...new Set(kids.map((k) => k.teamId))];
  const accounts = await payAccountsByTeam(teamIds);
  const visibleFunds = await db
    .select({ id: ledgerFunds.id, teamId: ledgerFunds.teamId, name: ledgerFunds.name })
    .from(ledgerFunds)
    .where(and(inArray(ledgerFunds.teamId, teamIds), eq(ledgerFunds.visibleToFamilies, true)))
    .orderBy(asc(ledgerFunds.id));
  const fundTotals = visibleFunds.length
    ? await db
        .select({ fundId: ledgerEntries.fundId, total: sql<number>`coalesce(sum(${ledgerEntries.cents}), 0)` })
        .from(ledgerEntries)
        .where(and(eq(ledgerEntries.accountType, "fund"), inArray(ledgerEntries.fundId, visibleFunds.map((f) => f.id))))
        .groupBy(ledgerEntries.fundId)
    : [];
  const fundTotal = new Map(fundTotals.map((f) => [f.fundId, -Number(f.total)]));
  // Names of all of the team's funds, so a cover from a hidden fund still says where it came from
  const allFunds = await db.select({ id: ledgerFunds.id, name: ledgerFunds.name, visible: ledgerFunds.visibleToFamilies }).from(ledgerFunds).where(inArray(ledgerFunds.teamId, teamIds));
  const fundName = new Map(allFunds.map((f) => [f.id, f.visible ? f.name : "the team"]));

  const pending = await db
    .select({ id: ledgerClaims.id, teamId: ledgerClaims.teamId, cents: ledgerClaims.cents, method: ledgerClaims.method, createdAt: ledgerClaims.createdAt })
    .from(ledgerClaims)
    .where(and(eq(ledgerClaims.userId, userId), inArray(ledgerClaims.teamId, teamIds), eq(ledgerClaims.status, "pending")))
    .orderBy(asc(ledgerClaims.id));

  return teamIds.map((teamId) => {
    const teamKids = kids.filter((k) => k.teamId === teamId);
    const teamRowsForTeam = rows.filter((r) => r.teamId === teamId);
    const teamItems = [...new Set(teamRowsForTeam.map((r) => r.itemId).filter((id): id is string => id !== null))]
      .map((id) => itemById.get(id)!)
      .filter(Boolean);
    const kidMoney = teamKids.map((k) => {
      const lines: MemberLine[] = teamRowsForTeam
        .filter((r) => r.playerId === k.playerId)
        .map((r) => ({ txnId: r.txnId, kind: r.kind, cents: r.cents, itemId: r.itemId, reversed: reversed.has(r.txnId) }));
      return { playerId: k.playerId, name: k.name, statement: statement(lines) };
    });
    const history: FamilyHistoryRow[] = teamRowsForTeam
      .map((r) => ({
        txnId: r.txnId,
        playerId: r.playerId!,
        kind: r.kind,
        cents: r.cents,
        itemName: r.itemId ? itemById.get(r.itemId)?.name ?? null : null,
        fundName: r.fundId ? fundName.get(r.fundId) ?? null : null,
        memo: r.memo,
        method: r.method,
        paidByYou: r.payerUserId === userId,
        occurredOn: r.occurredOn,
        reversed: reversed.has(r.txnId),
      }))
      .reverse();
    return {
      teamId,
      teamName: teamKids[0].teamName,
      payAccounts: accounts.get(teamId) ?? [],
      refCode: familyRefCode(teamId, userId),
      kids: kidMoney,
      items: teamItems.map((i) => ({ id: i.id, name: i.name, details: i.details, dueDate: i.dueDate, refundable: i.refundable, refundableCents: i.refundableCents, totalCents: i.totalCents, category: i.category })),
      history,
      funds: visibleFunds.filter((f) => f.teamId === teamId).map((f) => ({ id: f.id, name: f.name, balance: fundTotal.get(f.id) ?? 0 })),
      pending: pending.filter((p) => p.teamId === teamId),
      // One number for the family: a kid's credit counts toward a sibling's share
      owed: Math.max(0, sumCents(kidMoney.map((k) => k.statement.balance))),
      dueBack: Math.max(0, -sumCents(kidMoney.map((k) => k.statement.balance))),
    };
  });
}

// A family says they sent money. Only for their own kids on that team.
export async function createClaim(input: {
  teamId: string;
  userId: string;
  playerIds: string[];
  cents: Cents;
  method: PaymentMethod;
  note: string | null;
  clientKey: string;
}) {
  if (!Number.isSafeInteger(input.cents) || input.cents <= 0) throw new LedgerError("Enter how much you sent");
  if (input.playerIds.length === 0) throw new LedgerError("Pick who it's for");
  const clientKey = input.clientKey.trim();
  if (!clientKey || clientKey.length > 100) throw new LedgerError("Reload the page and try again");
  const [dupe] = await db
    .select({ id: ledgerClaims.id })
    .from(ledgerClaims)
    .where(and(eq(ledgerClaims.teamId, input.teamId), eq(ledgerClaims.clientKey, clientKey)))
    .limit(1);
  if (dupe) return dupe.id;
  try {
    const [row] = await db
      .insert(ledgerClaims)
      .values({
        teamId: input.teamId,
        userId: input.userId,
        playerIds: JSON.stringify(input.playerIds),
        cents: input.cents,
        method: input.method,
        note: input.note?.trim().slice(0, 300) || null,
        clientKey,
      })
      .returning({ id: ledgerClaims.id });
    return row.id;
  } catch (e) {
    if (e instanceof Error && e.message.includes("ledger_claims")) {
      const [row] = await db.select({ id: ledgerClaims.id }).from(ledgerClaims).where(and(eq(ledgerClaims.teamId, input.teamId), eq(ledgerClaims.clientKey, clientKey))).limit(1);
      if (row) return row.id;
    }
    throw e;
  }
}

export async function withdrawClaim(userId: string, claimId: string) {
  await db
    .update(ledgerClaims)
    .set({ status: "dismissed", resolvedBy: userId, resolvedAt: new Date().toISOString() })
    .where(and(eq(ledgerClaims.id, claimId), eq(ledgerClaims.userId, userId), eq(ledgerClaims.status, "pending")));
}

// ---------------------------------------------------------------------------
// Common writes

export async function memberBalances(teamId: string): Promise<Map<string, Cents>> {
  const rows = await db
    .select({
      accountType: ledgerEntries.accountType,
      playerId: ledgerEntries.playerId,
      userId: ledgerEntries.userId,
      total: sql<number>`coalesce(sum(${ledgerEntries.cents}), 0)`,
    })
    .from(ledgerEntries)
    .where(and(eq(ledgerEntries.teamId, teamId), inArray(ledgerEntries.accountType, ["player", "staff"])))
    .groupBy(ledgerEntries.accountType, ledgerEntries.playerId, ledgerEntries.userId);
  return new Map(rows.map((r) => [`${r.accountType}:${r.playerId ?? r.userId}`, Number(r.total)]));
}

// Money in from (or on behalf of) one or more members: pays what each owes,
// in proportion when it's short; anything over stays as credit on the first
// member unless the payer chose to donate it to a fund.
export async function recordPayment(
  input: Omit<PostInput, "kind" | "lines" | "fundId"> & { members: Member[]; cents: Cents; donateExtraTo?: string | null }
) {
  if (input.members.length === 0) throw new LedgerError("Pick who it's for");
  const owed = await memberBalances(input.teamId);
  const lines = paymentLines(
    input.cents,
    input.members.map((m) => ({ member: m, owedCents: owed.get(memberKey(m)) ?? 0 })),
    input.donateExtraTo ? { type: "fund", fundId: input.donateExtraTo } : { type: "credit" }
  );
  return postTxn({ ...input, kind: "payment", lines, fundId: input.donateExtraTo ?? null });
}

// ---------------------------------------------------------------------------
// Activity, as staff read it

export type ActivityRow = {
  id: string;
  kind: TxnKind;
  text: string;
  cents: Cents;
  occurredOn: string;
  by: string | null;
  memo: string | null;
  reversed: boolean;
  itemId: string | null;
};

export function describeBook(
  book: BookTxn[],
  names: { member: (m: Member) => string; item: (id: string) => string; fund: (id: string) => string; user: (id: string) => string | null }
): ActivityRow[] {
  const byId = new Map(book.map((t) => [t.id, t]));
  return book.map((t) => {
    const members = t.lines
      .filter((l) => l.account.type === "player" || l.account.type === "staff")
      .map((l) => names.member({ type: l.account.type as Member["type"], id: l.account.id! }));
    const who = members.length === 0 ? "" : members.length <= 2 ? members.join(" and ") : `${members.length} people`;
    const item = t.itemId ? names.item(t.itemId) : "team costs";
    const funds = t.lines.filter((l) => l.account.type === "fund");
    const fundIn = funds.find((l) => l.cents < 0);
    const fundOut = funds.find((l) => l.cents > 0);
    const staffLine = t.lines.find((l) => l.account.type === "staff");
    const from = t.payerName ? ` (from ${t.payerName})` : "";
    let text: string;
    switch (t.kind) {
      case "charge": text = `Invoiced ${who} for their share of ${item}`; break;
      case "adjust": text = `Updated shares of ${item} for ${who}`; break;
      case "settle": text = `Settled up ${item} for ${who}`; break;
      case "payment": text = `Payment for ${who}${from}${fundIn ? `, extra to ${names.fund(fundIn.account.id!)}` : ""}`; break;
      case "cover": text = `${fundOut ? names.fund(fundOut.account.id!) : "A fund"} covered ${item} for ${who}`; break;
      case "donation":
        text = t.itemId && !fundIn
          ? `${staffLine ? names.member({ type: "staff", id: staffLine.account.id! }) : t.payerName || "Someone"} covered part of ${item}${staffLine ? ", from money the team owed them" : ""}`
          : `Added to ${fundIn ? names.fund(fundIn.account.id!) : "a fund"}${members.length ? ` from ${who}'s credit` : from}`;
        break;
      case "transfer": text = `Moved from ${fundOut ? names.fund(fundOut.account.id!) : "?"} to ${fundIn ? names.fund(fundIn.account.id!) : "?"}`; break;
      case "expense":
        text = `Paid out for ${t.itemId ? item : fundOut ? `${names.fund(fundOut.account.id!)} spending` : "team costs"}${
          staffLine ? `, fronted by ${names.member({ type: "staff", id: staffLine.account.id! })}` : ""
        }${t.feeCents ? ` (includes a ${formatCents(t.feeCents)} fee)` : ""}`;
        break;
      case "reimburse": text = `Paid back ${who}`; break;
      case "credit": text = `Refund on ${item} owed to ${who}`; break;
      case "refund": text = `Paid back ${who}`; break;
      case "vendor_refund": text = `${item}: refund received`; break;
      case "reversal": {
        const original = t.reversesId ? byId.get(t.reversesId) : undefined;
        text = original ? `Undid a ${KIND_LABELS[original.kind]} from ${original.occurredOn}` : "Undid a transaction";
        break;
      }
      default: text = t.kind;
    }
    return {
      id: t.id,
      kind: t.kind,
      text,
      cents: sumCents(t.lines.filter((l) => l.cents > 0).map((l) => l.cents)),
      occurredOn: t.occurredOn,
      by: names.user(t.createdBy),
      memo: t.memo,
      reversed: t.reversed,
      itemId: t.itemId,
    };
  });
}

export async function userNames(ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map<string, string>();
  const rows = await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.id, unique));
  return new Map(rows.map((r) => [r.id, r.name || r.email.split("@")[0]]));
}

// Names for everything a team's activity can mention
export async function activityNames(teamId: string, book: BookTxn[], members: MemberSummary[], items: LedgerItem[]) {
  const funds = await db.select({ id: ledgerFunds.id, name: ledgerFunds.name }).from(ledgerFunds).where(eq(ledgerFunds.teamId, teamId));
  const users = await userNames(book.map((t) => t.createdBy));
  const memberName = new Map(members.map((m) => [memberKey(m.member), m.name]));
  const itemName = new Map(items.map((i) => [i.id, i.name]));
  const fundName = new Map(funds.map((f) => [f.id, f.name]));
  return {
    member: (m: Member) => memberName.get(memberKey(m)) ?? (m.type === "player" ? "a player" : "a staff member"),
    item: (id: string) => itemName.get(id) ?? "an item",
    fund: (id: string) => fundName.get(id) ?? "a fund",
    user: (id: string) => users.get(id) ?? null,
  };
}
