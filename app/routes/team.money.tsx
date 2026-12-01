import { teamWords, type TeamWords } from "~/utils/team-words";
import { useTeamWords } from "~/hooks/useTeamWords";
import type { Route } from "./+types/team.money";
import { Link, data, useFetcher } from "react-router";
import { and, eq } from "drizzle-orm";
import { db, ledgerClaims } from "~/db";
import { getUser } from "~/utils/auth.server";
import { requireTeamAccess } from "~/utils/team-access.server";
import {
  LedgerError,
  activityNames,
  describeBook,
  fundBalances,
  getItems,
  getMembers,
  loadBook,
  memberKey,
  parsePlayerIds,
  pendingClaims,
  recordPayment,
  reverseTxn,
  summarizeItems,
} from "~/utils/ledger.server";
import { FormError, newFormKey, readCents, readClientKey, readDate, readId, readMethod, runLedgerAction } from "~/utils/ledger-forms.server";
import { CATEGORY_LABELS, METHOD_LABELS, type PaymentMethod } from "~/utils/ledger";
import { formatCents, sumCents } from "~/utils/money";
import { todayISO } from "~/utils/dates";
import { Amount, Balance, RefundableBadge, DateField, LedgerForm, MethodField, MoneyField, ReceiptButton, ReceiptCheckbox, UndoButton } from "~/components/money";
import { Badge, Card, CardHeader, EmptyState, Page, PageHeader, buttonClass, cx, inputClass, labelClass, hintClass } from "~/components/ui";
import { Bank, CaretRight, CurrencyDollar, HandCoins, Invoice, Plus, Receipt } from "@phosphor-icons/react";
import { useState } from "react";
import { invoicePreview, pendingShareChanges, shareTotals } from "~/utils/billing.server";
import { teamIdFromCode } from "~/utils/team-access.server";
import { teamPath } from "~/utils/team-path";
import { teamFamilies } from "~/utils/billing.server";
import {
  addPayAccount,
  dismissReceivedPayment,
  payAccountsLastEmail,
  pendingClaimIdsCoveredByEmails,
  pendingReceivedPayments,
  recordReceivedPayment,
  teamPayAccounts,
} from "~/utils/payment-accounts.server";
import { PAY_PROVIDERS, PROVIDER_LABELS, accountLabel, isPayProvider, type PayProvider } from "~/utils/payment-accounts";
import { familyEmails, familyMembersFromKey } from "~/utils/billing.server";
import { afterPayment, appOrigin, receiptMessage, receiptsByTxn, sendReceiptNow } from "~/utils/receipts.server";

export function meta() {
  return [{ title: "Finances - BenchTalk" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await getUser(request);
  const { team } = await requireTeamAccess((await teamIdFromCode(params.teamCode)), user.id);
  const [book, items, allClaims, receivedRows, families, accounts] = await Promise.all([
    loadBook(team.id),
    getItems(team.id),
    pendingClaims(team.id),
    pendingReceivedPayments(team.id),
    teamFamilies(db, team.id),
    teamPayAccounts(team.id),
  ]);
  // A family's "I sent a payment" that a Venmo or Zelle email shows arrived:
  // recording that payment confirms it, so it isn't listed twice
  const covered = await pendingClaimIdsCoveredByEmails(team.id, receivedRows);
  const lastEmail = await payAccountsLastEmail(accounts);
  const claims = allClaims.filter((c) => !covered.includes(c.id));
  const familyName = new Map(families.map((f) => [f.key, f.name]));
  const members = await getMembers(team.id, book);
  const held = fundBalances(book);
  const names = await activityNames(team.id, book, members, items);
  const activity = describeBook(book, names).reverse().slice(0, 30);
  // Family payments in the list can have their receipt sent (again)
  const familyPayments = new Set(book.filter((t) => t.kind === "payment" && t.lines.some((l) => l.account.type === "player")).map((t) => t.id));
  const receipts = await receiptsByTxn(team.id, activity.filter((a) => familyPayments.has(a.id)).map((a) => a.id));
  const playerName = new Map(members.filter((m) => m.member.type === "player").map((m) => [m.member.id, m.name]));

  // Shares not invoiced yet still count as owed, marked as such
  const pending = await pendingShareChanges(db, team.id);
  const pendingByItem = new Map(pending.map((p) => [p.item.id, sumCents(p.changes.map((c) => c.cents))]));
  const pendingByMember = new Map<string, number>();
  for (const p of pending) for (const c of p.changes) pendingByMember.set(memberKey(c.member), (pendingByMember.get(memberKey(c.member)) ?? 0) + c.cents);
  const players = members.filter((m) => m.member.type === "player");
  const staff = members.filter((m) => m.member.type === "staff");
  return data({
    teamId: team.id,
    teamCode: team.code,
    payAccounts: accounts.map((a) => ({ id: a.id, provider: a.provider, handle: a.handle, name: a.name, lastEmailAt: lastEmail[a.id] ?? null })),
    formKey: newFormKey(),
    today: todayISO(),
    cash: held.cash,
    totals: {
      owedToTeam: sumCents(members.map((m) => m.statement.owed)),
      notInvoiced: sumCents([...pendingByMember.values()].filter((c) => c > 0)),
      dueBackToFamilies: sumCents(players.map((m) => m.statement.dueBack)),
      owedToStaff: sumCents(staff.map((m) => m.statement.dueBack)),
    },
    items: await shareTotals(team.id).then((totals) =>
      summarizeItems(book, items, members).map((s) => ({
        ...s,
        total: s.item.shareMode === "split" ? s.item.totalCents ?? 0 : totals.get(s.item.id) ?? s.charged,
        notInvoiced: pendingByItem.get(s.item.id) ?? 0,
      }))
    ),
    people: members
      .filter((m) => m.onTeam || m.statement.balance !== 0)
      .map((m) => ({
        key: memberKey(m.member),
        type: m.member.type,
        id: m.member.id,
        name: m.name,
        detail: m.detail,
        balance: m.statement.balance,
        notInvoiced: pendingByMember.get(memberKey(m.member)) ?? 0,
      })),
    claims: await Promise.all(
      claims.map(async (c) => ({ ...c, forNames: c.playerIds.map((id) => playerName.get(id) ?? "a player"), hasEmail: (await familyEmails(team.id, c.playerIds)).length > 0 }))
    ),
    receivedPayments: receivedRows.map((v) => ({
      id: v.id,
      provider: v.provider,
      payerName: v.payerName,
      cents: v.cents,
      note: v.note,
      paidOn: v.paidOn,
      sentTo: v.sentTo,
      verified: v.verified,
      familyKey: v.familyKey && familyName.has(v.familyKey) ? v.familyKey : null,
      matchedBy: v.matchedBy,
      coversClaim: allClaims.some((c) => covered.includes(c.id) && v.familyKey && familyMembersFromKey(v.familyKey).some((m) => c.playerIds.includes(m.id)) && c.cents === v.cents),
      alreadyRecorded: alreadyRecordedOn(book, v),
    })),
    // Whether a receipt can go out: only to a family with a parent email
    families: await Promise.all(
      families.map(async (f) => {
        const staff = f.key.startsWith("staff:");
        const kids = f.members.filter((m) => m.type === "player").map((m) => m.id);
        return { key: f.key, name: f.name, staff, hasEmail: !staff && (await familyEmails(team.id, kids)).length > 0 };
      })
    ),
    toInvoice: await invoicePreview(team.id).then((p) => ({ families: p.drafts.length, totalCents: p.totalCents })),
    activity: activity.map((a) => ({ ...a, receipt: familyPayments.has(a.id) && !a.reversed ? receipts[a.id] ?? { lastAt: null, count: 0 } : null })),
  });
}

export async function action({ request, params }: Route.ActionArgs) {
  const user = await getUser(request);
  const { team } = await requireTeamAccess((await teamIdFromCode(params.teamCode)), user.id);
  const formData = await request.formData();
  const intent = formData.get("_action");

  if (intent === "addAccount") {
    return runLedgerAction(async () => {
      const provider = formData.get("provider");
      if (!isPayProvider(provider)) throw new FormError("Pick Venmo or Zelle");
      await addPayAccount(team.id, provider, String(formData.get("handle") ?? ""), String(formData.get("name") ?? ""), user.id);
    });
  }

  if (intent === "confirmClaim") {
    return runLedgerAction(async () => {
      const claimId = readId(formData, "claimId");
      const [claim] = await db.select().from(ledgerClaims).where(and(eq(ledgerClaims.id, claimId), eq(ledgerClaims.teamId, team.id))).limit(1);
      if (!claim || claim.status !== "pending") throw new LedgerError("Someone already handled that payment");
      const playerIds = parsePlayerIds(claim.playerIds);
      const method = readMethod(formData);
      const posted = await recordPayment({
        teamId: team.id,
        members: playerIds.map((id) => ({ type: "player" as const, id })),
        cents: readCents(formData, "cents", "what arrived"),
        method,
        occurredOn: readDate(formData),
        payerUserId: claim.userId,
        createdBy: user.id,
        clientKey: readClientKey(formData),
        claimId: claim.id,
        memo: claim.note,
      });
      const receipt = await afterPayment({
        teamId: team.id,
        ...posted,
        by: user,
        receipt: formData.get("receipt") === "1",
        origin: appOrigin(request),
        how: `${method === "other" ? "a payment" : `a ${METHOD_LABELS[method].toLowerCase()} payment`} the ${teamWords(team.kind).family} said they sent`,
      });
      return receiptMessage(receipt);
    });
  }

  if (intent === "recordReceived") {
    // A payment from a forwarded Venmo or Zelle email always emails the family a receipt
    return runLedgerAction(async () => {
      const { provider, ...posted } = await recordReceivedPayment(team.id, readId(formData, "paymentId"), String(formData.get("familyKey") ?? ""), user.id);
      return receiptMessage(await afterPayment({ teamId: team.id, ...posted, by: user, receipt: true, origin: appOrigin(request), how: `a ${PROVIDER_LABELS[provider]} payment` }));
    });
  }

  if (intent === "sendReceipt") {
    return runLedgerAction(() => sendReceiptNow(team.id, readId(formData, "txnId"), user.id, appOrigin(request)));
  }

  if (intent === "dismissReceived") {
    return runLedgerAction(() => dismissReceivedPayment(team.id, readId(formData, "paymentId"), user.id));
  }

  if (intent === "dismissClaim") {
    return runLedgerAction(async () => {
      const claimId = readId(formData, "claimId");
      await db
        .update(ledgerClaims)
        .set({ status: "dismissed", resolvedBy: user.id, resolvedAt: new Date().toISOString() })
        .where(and(eq(ledgerClaims.id, claimId), eq(ledgerClaims.teamId, team.id), eq(ledgerClaims.status, "pending")));
    });
  }

  if (intent === "reverse") {
    return runLedgerAction(() => reverseTxn(team.id, readId(formData, "txnId"), user.id, readClientKey(formData)));
  }

  return data({ ok: false as const, error: "Unknown action" }, { status: 400 });
}

// A payment someone recorded by hand that looks like this Venmo or Zelle one: same
// amount, same family, within a few days. Shown as a warning, never decided for them.
function alreadyRecordedOn(book: Awaited<ReturnType<typeof loadBook>>, v: { familyKey: string | null; cents: number; paidOn: string | null }) {
  if (!v.familyKey) return null;
  const ids = new Set(familyMembersFromKey(v.familyKey).map((m) => m.id));
  const day = (d: string) => new Date(`${d}T12:00:00Z`).getTime();
  const paid = v.paidOn ?? todayISO();
  const hit = book.find(
    (t) =>
      t.kind === "payment" &&
      !t.reversed &&
      !t.clientKey.startsWith("venmo:") &&
      !t.clientKey.startsWith("zelle:") &&
      Math.abs(day(t.occurredOn) - day(paid)) <= 3 * 86400000 &&
      t.lines.some((l) => l.account.type === "cash" && l.cents === v.cents) &&
      t.lines.some((l) => (l.account.type === "player" || l.account.type === "staff") && l.account.id && ids.has(l.account.id))
  );
  return hit ? hit.occurredOn : null;
}

export default function Money({ loaderData }: Route.ComponentProps) {
  const w = useTeamWords();
  const { teamCode, payAccounts, formKey, today, cash, totals, items, people, claims, receivedPayments, families, activity, toInvoice } = loaderData;
  const base = teamPath(teamCode, "finances");
  const newItem = (
    <Link to={`${base}/items/new`} className={buttonClass()}>
      <Plus size={18} weight="bold" />
      New expense
    </Link>
  );

  return (
    <Page>
      <PageHeader
        title="Finances"
        description={`What ${w.families} and staff owe, what's been collected, and what's been paid out.`}
        actions={
          <>
            <Link to={`${base}/invoices`} className={buttonClass({ variant: "secondary" })}>
              <Invoice size={18} />
              Invoices
            </Link>
            {newItem}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Team balance"
          cents={cash - totals.owedToStaff - totals.dueBackToFamilies}
          hint={
            totals.owedToStaff || totals.dueBackToFamilies
              ? `${formatCents(cash)} held, less ${[totals.owedToStaff ? `${formatCents(totals.owedToStaff)} staff fronted` : "", totals.dueBackToFamilies ? `${formatCents(totals.dueBackToFamilies)} due back to ${w.families}` : ""].filter(Boolean).join(" and ")}`
              : "Collected, less what's been paid out"
          }
          icon={<Bank size={18} />}
        />
        <Stat
          label="Owed to the team"
          cents={totals.owedToTeam + totals.notInvoiced}
          hint={totals.notInvoiced ? `${formatCents(totals.notInvoiced)} not invoiced yet` : "On invoices, not paid yet"}
          icon={<HandCoins size={18} />}
        />
        <Stat label="Owed to staff" cents={totals.owedToStaff} hint="Money staff fronted, to pay back" icon={<CurrencyDollar size={18} />} />
        <Stat label={`Due back to ${w.families}`} cents={totals.dueBackToFamilies} hint="Refunds and credit to pay back" icon={<Receipt size={18} />} />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-8">
          {claims.length + receivedPayments.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 font-semibold">
                Payments to confirm <Badge tone="warning">{claims.length + receivedPayments.length}</Badge>
              </h2>
              <ul className="space-y-3">
                {receivedPayments.map((v) => (
                  <ReceivedPaymentCard key={v.id} payment={v} families={families} formKey={formKey} />
                ))}
                {claims.map((c) => (
                  <ClaimCard key={c.id} claim={c} formKey={formKey} today={today} />
                ))}
              </ul>
            </section>
          )}

          {toInvoice.families > 0 && (
            <Link
              to={`${base}/invoices`}
              className="flex items-center gap-4 rounded-2xl bg-primary-soft p-4 ring-1 ring-primary/30 transition hover:ring-primary"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-primary">
                <Invoice size={22} weight="fill" />
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-semibold text-ink">Ready to invoice</span>
                <span className="block text-muted">
                  {toInvoice.families} {toInvoice.families === 1 ? w.family : w.families} · <Amount cents={toInvoice.totalCents} className="font-semibold text-ink" /> not invoiced yet. {w.Families} only see it once you send.
                </span>
              </span>
              <CaretRight size={18} className="shrink-0 text-muted" />
            </Link>
          )}

          <section>
            <CardHeader title="Expenses" count={items.length} className="mb-3" />
            {items.length === 0 ? (
              <Card>
                <EmptyState icon={<Receipt size={24} />} title="No expenses yet" action={newItem}>
                  Add an expense like ref fees, a tournament or the hotel, and pick who shares it. Track what the team has paid and what each {w.family} still owes. {w.Families} pay you on Venmo or Zelle.
                </EmptyState>
              </Card>
            ) : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {items.map((s) => {
                  const total = s.total;
                  const pct = total ? Math.min(100, Math.round((s.collected / total) * 100)) : 0;
                  return (
                    <li key={s.item.id}>
                      <Link to={`${base}/items/${s.item.id}`} className="block h-full rounded-2xl bg-surface p-4 shadow-card ring-1 ring-line transition hover:ring-line-strong">
                        <div className="flex items-start justify-between gap-3">
                          <p className="min-w-0 font-semibold">{s.item.name}</p>
                          <Amount cents={total} className="font-semibold" />
                        </div>
                        <p className="mt-1 flex flex-wrap gap-1.5 text-sm text-muted">
                          <Badge>{CATEGORY_LABELS[s.item.category]}</Badge>
                          <RefundableBadge item={s.item} />
                          {s.item.settledAt && <Badge tone="success">Settled</Badge>}
                          {s.item.dueDate && <span>Due {s.item.dueDate}</span>}
                        </p>
                        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                          <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
                        </div>
                        <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
                          <Figure label="Collected" cents={s.collected} />
                          <Figure label="Still owed" cents={s.stillOwed + Math.max(0, s.notInvoiced)} />
                          <Figure label="Paid out" cents={s.passedOn} />
                        </dl>
                        {s.notInvoiced > 0 && <p className="mt-1 text-xs text-warning">{formatCents(s.notInvoiced)} not invoiced yet</p>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-3 font-semibold">Recent activity</h2>
            {activity.length === 0 ? (
              <p className="text-sm text-muted">Nothing yet.</p>
            ) : (
              <Card>
                <ul className="divide-y divide-line">
                  {activity.map((a) => (
                    <li key={a.id} className={cx("flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 text-sm", a.reversed && "text-muted line-through decoration-1")}>
                      <span className="min-w-0 flex-1">
                        {a.text}
                        {a.memo && <span className="block text-muted no-underline">{a.memo}</span>}
                        <span className="block text-xs text-muted">
                          {a.occurredOn}
                          {a.by && ` · ${a.by}`}
                        </span>
                      </span>
                      <Amount cents={a.cents} className="font-semibold" />
                      {a.receipt && <ReceiptButton txnId={a.id} formKey={formKey} sent={a.receipt.lastAt ? { lastAt: a.receipt.lastAt, count: a.receipt.count } : null} />}
                      {!a.reversed && !["reversal", "charge", "adjust", "settle"].includes(a.kind) && <UndoButton txnId={a.id} formKey={formKey} />}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        </div>

        <aside className="space-y-8">
          <PayAccountsCard accounts={payAccounts} formKey={formKey} base={base} />

          <section>
            <h2 className="mb-3 font-semibold">People</h2>
            <Card>
              <ul className="divide-y divide-line">
                {people.map((p) => (
                  <li key={p.key}>
                    <Link to={`${base}/${p.type}/${p.id}`} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-surface-2">
                      <span className="min-w-0 truncate">
                        {p.name}
                        {p.detail && <span className="ml-1.5 text-muted">{p.detail}</span>}
                      </span>
                      <Balance cents={p.balance + p.notInvoiced} note={p.notInvoiced ? "not invoiced" : undefined} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        </aside>
      </div>
    </Page>
  );
}

function Stat({ label, cents, hint, icon }: { label: string; cents: number; hint?: string; icon: React.ReactNode }) {
  return (
    <Card className="p-4">
      <p className="flex items-center gap-1.5 text-sm text-muted">
        {icon}
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-bold">
        <Amount cents={cents} />
      </p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

function Figure({ label, cents }: { label: string; cents: number }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold">
        <Amount cents={cents} />
      </dd>
    </div>
  );
}

function ClaimCard({
  claim,
  formKey,
  today,
}: {
  claim: { id: string; cents: number; method: PaymentMethod; from: string; forNames: string[]; note: string | null; createdAt: string; hasEmail: boolean };
  formKey: string;
  today: string;
}) {
  const w = useTeamWords();
  const dismiss = useFetcher();
  return (
    <li>
      <Card className="p-4">
        <p className="text-sm">
          <span className="font-semibold">{claim.from}</span> says they sent <Amount cents={claim.cents} className="font-semibold" /> on {METHOD_LABELS[claim.method]} for {claim.forNames.join(" and ")}.
        </p>
        {claim.note && <p className="mt-1 text-sm text-muted">“{claim.note}”</p>}
        <LedgerForm intent="confirmClaim" formKey={`${formKey}-${claim.id}`} submitLabel="Confirm it arrived" className="mt-3">
          <input type="hidden" name="claimId" value={claim.id} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <MoneyField name="cents" id={`claim-${claim.id}-cents`} label="What arrived" defaultCents={claim.cents} />
            <MethodField defaultValue={claim.method} />
            <DateField today={today} label="Arrived" />
          </div>
          <ReceiptCheckbox disabledReason={claim.hasEmail ? null : `There's no ${w.parentEmail} on file for this ${w.family}.`} />
        </LedgerForm>
        <dismiss.Form method="post" className="mt-2 border-t border-line pt-2">
          <input type="hidden" name="_action" value="dismissClaim" />
          <input type="hidden" name="claimId" value={claim.id} />
          <button type="submit" className="tap text-sm font-semibold text-muted hover:text-danger" disabled={dismiss.state !== "idle"}>
            It never arrived: dismiss
          </button>
        </dismiss.Form>
      </Card>
    </li>
  );
}

function ReceivedPaymentCard({
  payment,
  families,
  formKey,
}: {
  payment: {
    id: string;
    provider: PayProvider;
    payerName: string;
    cents: number;
    note: string | null;
    paidOn: string | null;
    verified: boolean;
    familyKey: string | null;
    matchedBy: string | null;
    coversClaim: boolean;
    alreadyRecorded: string | null;
  };
  families: { key: string; name: string; staff: boolean; hasEmail: boolean }[];
  formKey: string;
}) {
  const w = useTeamWords();
  const dismiss = useFetcher();
  const [familyKey, setFamilyKey] = useState(payment.familyKey ?? "");
  const matched = families.find((f) => f.key === payment.familyKey);
  const label = PROVIDER_LABELS[payment.provider];
  const noteWord = payment.provider === "zelle" ? "memo" : "note";
  const how =
    payment.matchedBy === "invoice"
      ? `Matched by the invoice number in the ${noteWord}.`
      : payment.matchedBy === "ref"
        ? `Matched by the ref code in the ${noteWord}.`
        : payment.matchedBy === "payer"
          ? `${payment.payerName} paid for them last time.`
          : payment.matchedBy === "name"
            ? w.kind === "adult"
              ? `This player is named ${payment.payerName}. Check it's them.`
              : `A parent in this family is named ${payment.payerName}. Check it's them.`
            : null;
  return (
    <li>
      <Card className="p-4">
        <p className="text-sm">
          <span className="font-semibold">{payment.payerName}</span> paid you <Amount cents={payment.cents} className="font-semibold" /> on {label}
          {payment.paidOn ? ` on ${shortDate(payment.paidOn)}` : ""}.
        </p>
        {payment.note && <p className="mt-1 text-sm text-muted">“{payment.note}”</p>}
        {!payment.verified && (
          <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-ink">
            {payment.provider === "zelle"
              ? "We couldn't confirm this email really came from your bank. Check that the money is in your account before you record it."
              : "We couldn't confirm this email really came from Venmo. Check that it's in your Venmo app before you record it."}
          </p>
        )}
        {payment.alreadyRecorded && (
          <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-ink">
            A {formatCents(payment.cents)} payment for them was already recorded on {shortDate(payment.alreadyRecorded)}. If that's this one, dismiss it here.
          </p>
        )}
        <LedgerForm intent="recordReceived" formKey={`${formKey}-v-${payment.id}`} submitLabel="Record it" className="mt-3">
          <input type="hidden" name="paymentId" value={payment.id} />
          <div>
            <label htmlFor={`venmo-${payment.id}-family`} className={labelClass}>
              Who it's for
            </label>
            <select
              id={`venmo-${payment.id}-family`}
              name="familyKey"
              value={familyKey}
              onChange={(e) => setFamilyKey(e.target.value)}
              className={inputClass}
              required
            >
              <option value="" disabled>
                Pick a {w.family}
              </option>
              <optgroup label={w.Families}>
                {families.filter((f) => !f.staff).map((f) => (
                  <option key={f.key} value={f.key}>{f.name}</option>
                ))}
              </optgroup>
              <optgroup label="Staff">
                {families.filter((f) => f.staff).map((f) => (
                  <option key={f.key} value={f.key}>{f.name}</option>
                ))}
              </optgroup>
            </select>
            <p className={hintClass}>
              {matched && familyKey === matched.key && how ? how : matched ? "You picked someone else: it's recorded for them." : `Nothing in the ${noteWord} said who it's from, so pick the ${w.family}.`}
              {payment.coversClaim ? " This also confirms the payment they told you about." : ""}
              {receiptNote(families.find((f) => f.key === familyKey), w)}
            </p>
          </div>
        </LedgerForm>
        <dismiss.Form method="post" className="mt-2 border-t border-line pt-2">
          <input type="hidden" name="_action" value="dismissReceived" />
          <input type="hidden" name="paymentId" value={payment.id} />
          <button type="submit" className="tap text-sm font-semibold text-muted hover:text-danger" disabled={dismiss.state !== "idle"}>
            Not a team payment: dismiss
          </button>
        </dismiss.Form>
      </Card>
    </li>
  );
}

function receiptNote(family: { staff: boolean; hasEmail: boolean } | undefined, w: TeamWords) {
  if (!family || family.staff) return "";
  return family.hasEmail ? ` The ${w.family} gets a receipt by email.` : ` There's no ${w.parentEmail} on file, so no receipt goes out.`;
}

function shortDate(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Where families send money: every Venmo and Zelle account, each opening its
// setup page (forwarding, edit, remove), and a form to add another
function PayAccountsCard({
  accounts,
  formKey,
  base,
}: {
  accounts: { id: string; provider: PayProvider; handle: string; name: string | null; lastEmailAt: string | null }[];
  formKey: string;
  base: string;
}) {
  const w = useTeamWords();
  const [adding, setAdding] = useState(accounts.length === 0);
  const [provider, setProvider] = useState<PayProvider>(accounts.some((a) => a.provider === "venmo") ? "zelle" : "venmo");
  return (
    <section>
      <h2 className="mb-3 font-semibold">How {w.families} pay</h2>
      <Card>
        {accounts.length > 0 && (
          <ul className="divide-y divide-line">
            {accounts.map((a) => (
              <li key={a.id}>
                <Link to={`${base}/accounts/${a.id}`} className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-surface-2">
                  <span className="min-w-0">
                    <span className="block truncate">
                      <span className="font-semibold">{PROVIDER_LABELS[a.provider]}</span> {accountLabel(a)}
                    </span>
                    <span className="block text-muted">
                      {a.lastEmailAt
                        ? `Matching payments. Last one ${new Date(a.lastEmailAt.replace(" ", "T") + (a.lastEmailAt.includes("Z") ? "" : "Z")).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.`
                        : "Set up matching payments"}
                    </span>
                  </span>
                  <CaretRight size={16} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className={cx("p-4", accounts.length > 0 && "border-t border-line")}>
          {adding ? (
            <LedgerForm intent="addAccount" formKey={`${formKey}-account`} submitLabel="Add it" onDone={() => setAdding(false)}>
              <fieldset>
                <legend className={labelClass}>{accounts.length ? "Add another way to pay" : `Where ${w.families} send money`}</legend>
                <div className="flex gap-2">
                  {PAY_PROVIDERS.map((p) => (
                    <label key={p} className={cx(buttonClass({ variant: provider === p ? "primary" : "secondary", size: "sm" }), "cursor-pointer")}>
                      <input type="radio" name="provider" value={p} checked={provider === p} onChange={() => setProvider(p)} className="sr-only" />
                      {PROVIDER_LABELS[p]}
                    </label>
                  ))}
                </div>
              </fieldset>
              {provider === "venmo" ? (
                <div>
                  <label htmlFor="account-handle" className={labelClass}>Venmo username</label>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted" aria-hidden>@</span>
                    <input id="account-handle" key="venmo" name="handle" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="your-venmo" className={cx(inputClass, "pl-7")} required />
                  </div>
                  <p className={hintClass}>Their Pay button opens Venmo with the amount filled in.</p>
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="account-handle" className={labelClass}>Zelle email or phone</label>
                    <input id="account-handle" key="zelle" name="handle" type="text" inputMode="email" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="coach@example.com" className={inputClass} required />
                  </div>
                  <div>
                    <label htmlFor="account-name" className={labelClass}>Name on the account (optional)</label>
                    <input id="account-name" name="name" type="text" placeholder="Sam Rivera" className={inputClass} />
                    <p className={hintClass}>Zelle shows {w.families} this name before they send, so they know it's you.</p>
                  </div>
                </>
              )}
            </LedgerForm>
          ) : (
            <button
              type="button"
              onClick={() => {
                setProvider(accounts.some((a) => a.provider === "venmo") ? "zelle" : "venmo");
                setAdding(true);
              }}
              className="tap flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              <Plus size={16} weight="bold" />
              Add Venmo or Zelle
            </button>
          )}
          {accounts.length === 0 && <p className="mt-3 text-xs text-muted">With none, {w.families} are told to pay you the way you asked.</p>}
        </div>
      </Card>
    </section>
  );
}
