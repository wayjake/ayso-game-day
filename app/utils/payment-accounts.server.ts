import { teamKindById } from "~/utils/team-access.server";
import { grantsAccess, linkingContact } from "~/utils/access-filters.server";
import { teamWords } from "~/utils/team-words";
import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { contacts, db, guardians, inboundEmails, ledgerClaims, ledgerInvoices, ledgerReceivedPayments, ledgerTxns, paymentAccounts, users, type PaymentAccount } from "~/db";
import { familyMembersFromKey, teamFamilies, type Family } from "~/utils/billing.server";
import { sendingDomain, type ReceivedEmail } from "~/utils/email.server";
import { getHeader, parseAddress } from "~/utils/email-reply";
import { familyRefCode, memberKey, parsePlayerIds, recordPayment, teamCodeFor } from "~/utils/ledger.server";
export { payAccountsByTeam } from "~/utils/ledger.server";
import { LedgerError } from "~/utils/ledger";
import { formatCents } from "~/utils/money";
import { alertStaff } from "~/utils/staff-alerts.server";
import { teamPath } from "~/utils/team-path";
import { PROVIDER_LABELS, cleanHandle, type PayProvider } from "~/utils/payment-accounts";
import {
  GMAIL_FORWARDING_SENDER,
  PAY_TOKEN_ALPHABET,
  PAY_TOKEN_LENGTH,
  VENMO_SENDER,
  dmarcPassed,
  forwardAddress,
  invoiceNumbersIn,
  nameKey,
  parseForwardAddress,
  parseGmailForwardingConfirmation,
  parseVenmoPaymentEmail,
  parseZellePaymentEmail,
  refCodesIn,
  venmoDmarcPassed,
  zelleBankFor,
  type PaymentEmail,
} from "~/utils/payment-emails";

// A team's Venmo and Zelle accounts, and the payment emails forwarded to them.
// Venmo's "paid you" emails and a bank's Zelle "sent you" emails, forwarded by
// the coach's inbox to the account's own address, become payments to record
// with one tap. Nothing posts on its own: staff check and tap Record it. Rules
// for reading the emails are in payment-emails.ts, for the accounts in
// payment-accounts.ts.

// ---------------------------------------------------------------------------
// Accounts

export async function teamPayAccounts(teamId: string): Promise<PaymentAccount[]> {
  return db
    .select()
    .from(paymentAccounts)
    .where(and(eq(paymentAccounts.teamId, teamId), isNull(paymentAccounts.removedAt)))
    .orderBy(asc(paymentAccounts.id));
}

export async function getPayAccount(teamId: string, accountId: string) {
  const [account] = await db
    .select()
    .from(paymentAccounts)
    .where(and(eq(paymentAccounts.id, accountId), eq(paymentAccounts.teamId, teamId), isNull(paymentAccounts.removedAt)))
    .limit(1);
  return account ?? null;
}

function readAccount(provider: PayProvider, handleInput: string, nameInput: string) {
  const cleaned = cleanHandle(provider, handleInput);
  if ("error" in cleaned) throw new LedgerError(cleaned.error);
  const name = nameInput.replace(/\s+/g, " ").trim().slice(0, 80) || null;
  return { handle: cleaned.handle, name };
}

async function refuseDuplicate(teamId: string, provider: PayProvider, handle: string, except?: string) {
  const same = await db
    .select({ id: paymentAccounts.id })
    .from(paymentAccounts)
    .where(
      and(
        eq(paymentAccounts.teamId, teamId),
        eq(paymentAccounts.provider, provider),
        isNull(paymentAccounts.removedAt),
        sql`lower(${paymentAccounts.handle}) = ${handle.toLowerCase()}`,
        except ? ne(paymentAccounts.id, except) : undefined
      )
    )
    .limit(1);
  if (same.length) throw new LedgerError(`The team already has that ${PROVIDER_LABELS[provider]} account`);
}

export async function addPayAccount(teamId: string, provider: PayProvider, handleInput: string, nameInput: string, by: string) {
  const { handle, name } = readAccount(provider, handleInput, nameInput);
  await refuseDuplicate(teamId, provider, handle);
  const [row] = await db.insert(paymentAccounts).values({ teamId, provider, handle, name, createdBy: by }).returning();
  return row;
}

export async function updatePayAccount(teamId: string, accountId: string, handleInput: string, nameInput: string) {
  const account = await getPayAccount(teamId, accountId);
  if (!account) throw new LedgerError("That account was removed");
  const { handle, name } = readAccount(account.provider, handleInput, nameInput);
  await refuseDuplicate(teamId, account.provider, handle, account.id);
  await db.update(paymentAccounts).set({ handle, name }).where(eq(paymentAccounts.id, account.id));
}

// Families stop seeing it. Its row stays, so its payments still read right
// and emails a forward still sends to it are dropped quietly.
export async function removePayAccount(teamId: string, accountId: string) {
  await db
    .update(paymentAccounts)
    .set({ removedAt: new Date().toISOString() })
    .where(and(eq(paymentAccounts.id, accountId), eq(paymentAccounts.teamId, teamId), isNull(paymentAccounts.removedAt)));
}

function newToken() {
  return Array.from({ length: PAY_TOKEN_LENGTH }, () => PAY_TOKEN_ALPHABET[crypto.randomInt(PAY_TOKEN_ALPHABET.length)]).join("");
}

// The account's forwarding address, made the first time anyone asks. Null
// when the app has no sending domain (no EMAIL_FROM).
export async function payAccountAddress(account: Pick<PaymentAccount, "id" | "provider" | "emailToken">) {
  const domain = sendingDomain();
  if (!domain) return null;
  if (account.emailToken) return forwardAddress(account.provider, account.emailToken, domain);
  await db.update(paymentAccounts).set({ emailToken: newToken() }).where(and(eq(paymentAccounts.id, account.id), isNull(paymentAccounts.emailToken)));
  const [again] = await db.select({ token: paymentAccounts.emailToken }).from(paymentAccounts).where(eq(paymentAccounts.id, account.id)).limit(1);
  return again?.token ? forwardAddress(account.provider, again.token, domain) : null;
}

// ---------------------------------------------------------------------------
// Receiving the emails

// Every address the email was delivered to. A forwarded email keeps its own
// To (the coach's address), so the forwarding address may only be in the
// delivery headers.
function deliveredTo(email: ReceivedEmail) {
  const values = [
    ...(email.to ?? []),
    ...["x-forwarded-to", "delivered-to", "x-original-to", "envelope-to"].map((h) => getHeader(email.headers, h) ?? ""),
  ];
  return values
    .flatMap((v) => v.split(/[,\s]+/))
    .map((v) => parseAddress(v)?.address ?? null)
    .filter((a): a is string => Boolean(a));
}

// The account whose address it was sent to, removed ones included
async function accountForAddresses(addresses: string[]) {
  const domain = sendingDomain();
  if (!domain) return null;
  for (const address of addresses) {
    const parsed = parseForwardAddress(address, domain);
    if (!parsed) continue;
    const [account] = await db
      .select()
      .from(paymentAccounts)
      .where(and(eq(paymentAccounts.emailToken, parsed.token), eq(paymentAccounts.provider, parsed.provider)))
      .limit(1);
    if (account) return account;
  }
  return null;
}

// Who a payment is from: invoice numbers in the note first (the pay link),
// then a ref code (the family app), then whoever this payer was last time,
// then a family whose parent has exactly the payer's name
async function matchFamily(teamId: string, note: string | null, payerName: string, families: Family[]) {
  const byMember = new Map<string, Family>();
  for (const f of families) for (const m of f.members) byMember.set(memberKey(m), f);
  const currentFamily = (key: string) => {
    const first = familyMembersFromKey(key)[0];
    return first ? byMember.get(memberKey(first)) ?? null : null;
  };
  const familyOfPlayer = (playerId: string | null) => (playerId ? byMember.get(memberKey({ type: "player", id: playerId })) ?? null : null);

  const numbers = invoiceNumbersIn(note);
  if (numbers.length) {
    const invoices = await db
      .select({ familyKey: ledgerInvoices.familyKey })
      .from(ledgerInvoices)
      .where(and(eq(ledgerInvoices.teamId, teamId), inArray(ledgerInvoices.number, numbers)));
    const found = new Set(invoices.map((i) => currentFamily(i.familyKey)?.key).filter(Boolean));
    if (found.size === 1) return { familyKey: [...found][0]!, matchedBy: "invoice" as const };
  }

  // Past guests included: their money is still on the books. `counts` is
  // whether the account still grants access for the team's kind (a parent
  // left from a youth season doesn't on an adult team): a ref code is explicit
  // and still matches, a name doesn't.
  const parents = await db
    .select({ userId: guardians.userId, playerId: guardians.playerId, name: users.name, counts: sql<number>`${grantsAccess()}` })
    .from(guardians)
    .innerJoin(users, eq(users.id, guardians.userId))
    .where(eq(guardians.teamId, teamId));

  const codes = refCodesIn(note);
  if (codes.length) {
    const found = new Set<string>();
    for (const p of parents) {
      if (!codes.includes(familyRefCode(teamId, p.userId))) continue;
      const family = familyOfPlayer(p.playerId);
      if (family) found.add(family.key);
    }
    if (found.size === 1) return { familyKey: [...found][0], matchedBy: "ref" as const };
  }

  const [before] = await db
    .select({ familyKey: ledgerReceivedPayments.familyKey })
    .from(ledgerReceivedPayments)
    .where(
      and(
        eq(ledgerReceivedPayments.teamId, teamId),
        eq(ledgerReceivedPayments.status, "recorded"),
        sql`lower(${ledgerReceivedPayments.payerName}) = ${payerName.toLowerCase()}`
      )
    )
    .orderBy(desc(ledgerReceivedPayments.id))
    .limit(1);
  const family = before?.familyKey ? currentFamily(before.familyKey) : null;
  if (family) return { familyKey: family.key, matchedBy: "payer" as const };

  // Bank accounts carry legal names, so a Zelle payer is often a parent by
  // name. Only a full match to exactly one family counts; staff still check.
  const key = nameKey(payerName);
  if (key.includes(" ")) {
    const named = await db
      .select({ playerId: contacts.playerId, name: contacts.name })
      .from(contacts)
      // On an adult team only the player's own contact: a parent left from a youth season isn't family here
      .where(and(eq(contacts.teamId, teamId), or(isNull(contacts.relationship), ne(contacts.relationship, "emergency")), linkingContact()));
    const found = new Set<string>();
    for (const person of [...named, ...parents.filter((p) => Boolean(p.counts))]) {
      if (!person.name || nameKey(person.name) !== key) continue;
      const f = familyOfPlayer(person.playerId);
      if (f) found.add(f.key);
    }
    if (found.size === 1) return { familyKey: [...found][0], matchedBy: "name" as const };
  }
  return { familyKey: null, matchedBy: null };
}

function keepOut(inboundId: string, set: Partial<typeof inboundEmails.$inferInsert>) {
  return db.update(inboundEmails).set({ status: "dismissed", ...set }).where(eq(inboundEmails.id, inboundId));
}

// Called for every received email, after it's stored. True when it was a
// payment email, a forwarding confirmation, or anything else sent to a
// payment account's address, none of which go to families or "Emails to sort".
export async function receivePaymentEmail(inbound: typeof inboundEmails.$inferSelect, email: ReceivedEmail) {
  const account = await accountForAddresses(deliveredTo(email));

  if (inbound.fromEmail === GMAIL_FORWARDING_SENDER && account) {
    // Kept so the account's setup page can show the code
    await keepOut(inbound.id, { matchedBy: "gmail-forwarding", teamId: account.teamId });
    return true;
  }

  if (account?.provider === "zelle") {
    const parsed = account.removedAt ? null : parseZellePaymentEmail({ subject: email.subject, html: email.html, text: email.text });
    const bank = zelleBankFor(inbound.fromEmail);
    // A bank's other alerts (money sent, a new recipient) are the coach's own
    // business, so their text isn't kept. Anything else is, so the setup page
    // can show another mail provider's confirmation.
    const private_ = Boolean(bank) || /zelle/i.test(`${email.subject ?? ""} ${email.text ?? ""}`);
    await keepOut(inbound.id, { matchedBy: "zelle", teamId: account.teamId, ...(parsed || !private_ ? {} : { text: null }) });
    if (!parsed) return true;
    const verified = Boolean(bank) && dmarcPassed(bank!.domain, email.authentication, email.headers);
    await savePayment({ teamId: account.teamId, account, inboundId: inbound.id, messageId: inbound.emailMessageId, parsed, verified, bankName: bank?.name ?? null });
    return true;
  }

  if (inbound.fromEmail !== VENMO_SENDER) {
    if (!account) return false;
    // Something else sent to the Venmo address: keep it out of everyone's way
    await keepOut(inbound.id, { matchedBy: "venmo", teamId: account.teamId });
    return true;
  }

  const parsed = parseVenmoPaymentEmail({ subject: email.subject, html: email.html, text: email.text });
  const verified = venmoDmarcPassed(email.authentication, email.headers);
  // No forwarding address: the Venmo account it was paid to can still say
  // which team, but only from an email that really is Venmo's (anyone can see
  // a team's handle on its pay page)
  let venmoAccount = account;
  if (!venmoAccount && verified && parsed?.sentTo) {
    const byHandle = await db
      .select()
      .from(paymentAccounts)
      .where(and(eq(paymentAccounts.provider, "venmo"), isNull(paymentAccounts.removedAt), sql`lower(${paymentAccounts.handle}) = ${parsed.sentTo.toLowerCase()}`));
    if (new Set(byHandle.map((a) => a.teamId)).size === 1) venmoAccount = byHandle[0];
  }
  if (!venmoAccount) return false;

  // A Venmo email that isn't money in (a payment the coach sent, a login
  // code): not the team's business, so its text isn't kept
  await keepOut(inbound.id, { matchedBy: "venmo", teamId: venmoAccount.teamId, ...(parsed ? {} : { text: null }) });
  if (!parsed || venmoAccount.removedAt) return true;
  await savePayment({ teamId: venmoAccount.teamId, account: venmoAccount, inboundId: inbound.id, messageId: inbound.emailMessageId, parsed, verified, bankName: null });
  return true;
}

async function savePayment({
  teamId,
  account,
  inboundId,
  messageId,
  parsed,
  verified,
  bankName,
}: {
  teamId: string;
  account: PaymentAccount;
  inboundId: string;
  messageId: string | null;
  parsed: PaymentEmail;
  verified: boolean;
  bankName: string | null;
}) {
  const provider = account.provider;
  const label = PROVIDER_LABELS[provider];
  const families = await teamFamilies(db, teamId);
  const match = await matchFamily(teamId, parsed.note, parsed.payerName, families);
  const [row] = await db
    .insert(ledgerReceivedPayments)
    .values({
      teamId,
      provider,
      accountId: account.id,
      inboundEmailId: inboundId,
      providerTxnId: parsed.transactionId ?? `email:${messageId ?? inboundId}`,
      payerName: parsed.payerName.slice(0, 120),
      cents: parsed.cents,
      note: parsed.note?.slice(0, 300) ?? null,
      sentTo: parsed.sentTo,
      paidOn: parsed.paidOn,
      familyKey: match.familyKey,
      matchedBy: match.matchedBy,
      verified,
    })
    .onConflictDoNothing()
    .returning();
  if (!row) return; // Already had this one (forwarded twice)

  const source = provider === "zelle" ? bankName ?? "your bank" : "Venmo";
  const w = teamWords(await teamKindById(teamId));
  const family = match.familyKey ? families.find((f) => f.key === match.familyKey) : null;
  const title = verified
    ? `${parsed.payerName} paid you ${formatCents(parsed.cents)} on ${label}`
    : `Check ${label}: an email says ${parsed.payerName} paid ${formatCents(parsed.cents)}`;
  const body = !verified
    ? `We couldn't confirm it came from ${source}. Check your ${provider === "zelle" ? "bank account" : "Venmo app"} before you record it.`
    : family
      ? `For ${family.name}. Tap to record it.`
      : "Tap to pick who it's for and record it.";
  await alertStaff(teamId, "venmo", {
    title,
    body,
    emailText: !verified
      ? `${body}\n\nRecord it from Payments to confirm on the team's Finances page, or dismiss it there.`
      : `${family ? `It looks like it's for ${family.name}.` : `Nothing in the ${provider === "zelle" ? "memo" : "note"} said who it's from, so pick the ${w.family}.`}${parsed.note ? ` The ${provider === "zelle" ? "memo" : "note"} says “${parsed.note.slice(0, 200)}”.` : ""}\n\nRecord it from Payments to confirm on the team's Finances page. The ${w.family} gets a receipt by email once it's recorded.`,
    url: teamPath(await teamCodeFor(teamId), "finances"),
    tag: `ledger-venmo-${row.id}`,
    emailKey: `venmo-${row.id}`,
  });
}

// ---------------------------------------------------------------------------
// For staff

export async function pendingReceivedPayments(teamId: string) {
  return db
    .select()
    .from(ledgerReceivedPayments)
    .where(and(eq(ledgerReceivedPayments.teamId, teamId), eq(ledgerReceivedPayments.status, "pending")))
    .orderBy(asc(ledgerReceivedPayments.id));
}

// A family's "I sent a payment" for the same amount: recording the forwarded
// payment confirms it too, so the money isn't counted twice
async function matchingClaim(teamId: string, playerIds: string[], cents: number) {
  if (playerIds.length === 0) return null;
  const claims = await db
    .select()
    .from(ledgerClaims)
    .where(and(eq(ledgerClaims.teamId, teamId), eq(ledgerClaims.status, "pending"), eq(ledgerClaims.cents, cents)))
    .orderBy(asc(ledgerClaims.id));
  return claims.find((c) => parsePlayerIds(c.playerIds).some((id) => playerIds.includes(id))) ?? null;
}

export async function pendingClaimIdsCoveredByEmails(teamId: string, rows: { familyKey: string | null; cents: number }[]) {
  const ids: string[] = [];
  for (const row of rows) {
    if (!row.familyKey) continue;
    const playerIds = familyMembersFromKey(row.familyKey).filter((m) => m.type === "player").map((m) => m.id);
    const claim = await matchingClaim(teamId, playerIds, row.cents);
    if (claim && !ids.includes(claim.id)) ids.push(claim.id);
  }
  return ids;
}

// The provider's own id: the same payment posts once. Undone and recorded
// again, it gets the next number, since the first key is spent.
async function receivedClientKey(teamId: string, provider: PayProvider, providerTxnId: string) {
  const base = `${provider}:${providerTxnId}`.slice(0, 90);
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(ledgerTxns)
    .where(and(eq(ledgerTxns.teamId, teamId), sql`(${ledgerTxns.clientKey} = ${base} or ${ledgerTxns.clientKey} like ${`${base}:%`})`));
  const used = Number(row?.n ?? 0);
  return used === 0 ? base : `${base}:${used + 1}`;
}

export async function recordReceivedPayment(teamId: string, paymentId: string, familyKey: string, by: string) {
  const [row] = await db
    .select()
    .from(ledgerReceivedPayments)
    .where(and(eq(ledgerReceivedPayments.id, paymentId), eq(ledgerReceivedPayments.teamId, teamId)))
    .limit(1);
  if (!row || row.status !== "pending") throw new LedgerError("Someone already handled that payment");
  const family = (await teamFamilies(db, teamId)).find((f) => f.key === familyKey);
  if (!family) throw new LedgerError("Pick who it's for");

  const label = PROVIDER_LABELS[row.provider];
  const playerIds = family.members.filter((m) => m.type === "player").map((m) => m.id);
  const claim = await matchingClaim(teamId, playerIds, row.cents);
  const posted = await recordPayment({
    teamId,
    members: family.members,
    cents: row.cents,
    method: row.provider,
    occurredOn: row.paidOn,
    payerName: row.payerName,
    payerUserId: claim?.userId ?? null,
    claimId: claim?.id,
    memo: row.note ? `${label}: ${row.note}` : label,
    createdBy: by,
    clientKey: await receivedClientKey(teamId, row.provider, row.providerTxnId),
  });
  await db
    .update(ledgerReceivedPayments)
    .set({ status: "recorded", familyKey, txnId: posted.txnId, resolvedBy: by, resolvedAt: new Date().toISOString() })
    .where(eq(ledgerReceivedPayments.id, row.id));
  return { ...posted, provider: row.provider };
}

export async function dismissReceivedPayment(teamId: string, paymentId: string, by: string) {
  await db
    .update(ledgerReceivedPayments)
    .set({ status: "dismissed", resolvedBy: by, resolvedAt: new Date().toISOString() })
    .where(and(eq(ledgerReceivedPayments.id, paymentId), eq(ledgerReceivedPayments.teamId, teamId), eq(ledgerReceivedPayments.status, "pending")));
}

// This account's payments. Venmo payments from before accounts existed have
// no account, and belong to the team's Venmo.
function paymentsOf(account: PaymentAccount) {
  return account.provider === "venmo"
    ? and(
        eq(ledgerReceivedPayments.teamId, account.teamId),
        or(eq(ledgerReceivedPayments.accountId, account.id), and(isNull(ledgerReceivedPayments.accountId), eq(ledgerReceivedPayments.provider, "venmo")))
      )
    : eq(ledgerReceivedPayments.accountId, account.id);
}

// What the setup page shows: the address, Gmail's code while it's fresh, and
// whether anything has arrived yet
export async function payAccountSetupStatus(account: PaymentAccount) {
  const address = await payAccountAddress(account);
  const token = address?.split("@")[0].split("-")[1] ?? null;
  const [confirmation] = token
    ? await db
        .select({ subject: inboundEmails.subject, text: inboundEmails.text, receivedAt: inboundEmails.receivedAt })
        .from(inboundEmails)
        .where(
          and(
            eq(inboundEmails.teamId, account.teamId),
            eq(inboundEmails.matchedBy, "gmail-forwarding"),
            sql`${inboundEmails.toEmails} like ${`%${token}%`}`
          )
        )
        .orderBy(desc(inboundEmails.id))
        .limit(1)
    : [];
  const gmail = confirmation ? parseGmailForwardingConfirmation(confirmation.subject, confirmation.text) : null;
  const fresh = confirmation && Date.now() - new Date(confirmation.receivedAt).getTime() < 7 * 24 * 3600 * 1000;
  const [latest] = await db
    .select({ createdAt: ledgerReceivedPayments.createdAt, payerName: ledgerReceivedPayments.payerName, cents: ledgerReceivedPayments.cents })
    .from(ledgerReceivedPayments)
    .where(paymentsOf(account))
    .orderBy(desc(ledgerReceivedPayments.id))
    .limit(1);
  const [any] = await db
    .select({ receivedAt: inboundEmails.receivedAt })
    .from(inboundEmails)
    .where(and(eq(inboundEmails.teamId, account.teamId), eq(inboundEmails.matchedBy, account.provider)))
    .orderBy(desc(inboundEmails.id))
    .limit(1);
  return {
    address,
    gmailCode: gmail && fresh ? { ...gmail, receivedAt: confirmation!.receivedAt } : null,
    lastPayment: latest ?? null,
    lastEmailAt: any?.receivedAt ?? null,
  };
}

// For the Finances page's list: when each account last had a payment email
export async function payAccountsLastEmail(accounts: PaymentAccount[]) {
  const result: Record<string, string | null> = {};
  for (const account of accounts) {
    const [latest] = await db
      .select({ createdAt: ledgerReceivedPayments.createdAt })
      .from(ledgerReceivedPayments)
      .where(paymentsOf(account))
      .orderBy(desc(ledgerReceivedPayments.id))
      .limit(1);
    result[account.id] = latest?.createdAt ?? null;
  }
  return result;
}

// The Finances tab's badge: payments from emails to record, plus families'
// "I sent a payment" not already covered by one of them
export async function countPaymentsToConfirm(teamId: string) {
  const received = await pendingReceivedPayments(teamId);
  const covered = await pendingClaimIdsCoveredByEmails(teamId, received);
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(ledgerClaims)
    .where(and(eq(ledgerClaims.teamId, teamId), eq(ledgerClaims.status, "pending")));
  return received.length + Number(row?.n ?? 0) - covered.length;
}
