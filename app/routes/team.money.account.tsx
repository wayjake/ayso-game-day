import { useTeamWords } from "~/hooks/useTeamWords";
import type { Route } from "./+types/team.money.account";
import { useEffect, useState } from "react";
import { Link, data, redirect, useFetcher, useRevalidator } from "react-router";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, inboundEmails } from "~/db";
import { getUser } from "~/utils/auth.server";
import { requireTeamAccess, teamIdFromCode } from "~/utils/team-access.server";
import { teamPath } from "~/utils/team-path";
import { formatCents } from "~/utils/money";
import { parseId } from "~/utils/ids";
import { getPayAccount, payAccountSetupStatus, removePayAccount, updatePayAccount } from "~/utils/payment-accounts.server";
import { VENMO_SENDER, ZELLE_BANKS, zelleBankFor } from "~/utils/payment-emails";
import { PROVIDER_LABELS, accountLabel } from "~/utils/payment-accounts";
import { newFormKey, runLedgerAction } from "~/utils/ledger-forms.server";
import { LedgerForm } from "~/components/money";
import { Alert, Card, Page, PageHeader, buttonClass, cx, hintClass, inputClass, labelClass } from "~/components/ui";
import { ArrowSquareOut, CheckCircle, Copy, EnvelopeSimple } from "@phosphor-icons/react";

// One Venmo or Zelle account: its forwarding address and how to set up the
// coach's Gmail to forward the payment emails there, plus editing or
// removing it. Staff only.

export function meta({ data: d }: Route.MetaArgs) {
  return [{ title: `Match ${d ? PROVIDER_LABELS[d.account.provider] : ""} payments - BenchTalk` }];
}

async function load(request: Request, params: Route.LoaderArgs["params"]) {
  const user = await getUser(request);
  const { team } = await requireTeamAccess(await teamIdFromCode(params.teamCode), user.id);
  const accountId = parseId(params.accountId);
  const account = accountId ? await getPayAccount(team.id, accountId) : null;
  if (!account) throw data("That account isn't on the team any more", { status: 404 });
  return { user, team, account };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { team, account } = await load(request, params);
  const status = await payAccountSetupStatus(account);

  // Any other email that reached the address lately (another provider's
  // confirmation, say), so the coach can read it here. Staff only.
  const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const recent = await db
    .select({ fromEmail: inboundEmails.fromEmail, subject: inboundEmails.subject, text: inboundEmails.text, receivedAt: inboundEmails.receivedAt })
    .from(inboundEmails)
    .where(and(eq(inboundEmails.teamId, team.id), inArray(inboundEmails.matchedBy, [account.provider, "gmail-forwarding"])))
    .orderBy(desc(inboundEmails.id))
    .limit(5);
  const other = recent.find((e) => (account.provider === "venmo" ? e.fromEmail !== VENMO_SENDER : !zelleBankFor(e.fromEmail)) && e.text);

  return data({
    teamCode: team.code,
    account: { id: account.id, provider: account.provider, handle: account.handle, name: account.name },
    formKey: newFormKey(),
    ...status,
    otherEmail: other && other.receivedAt > weekAgo && !status.gmailCode ? { ...other, text: (other.text ?? "").slice(0, 600) } : null,
  });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { team, account } = await load(request, params);
  const formData = await request.formData();
  const intent = formData.get("_action");
  if (intent === "remove") {
    await removePayAccount(team.id, account.id);
    return redirect(teamPath(team.code, "finances"));
  }
  return runLedgerAction(() => updatePayAccount(team.id, account.id, String(formData.get("handle") ?? ""), String(formData.get("name") ?? "")));
}

const GMAIL_FORWARDING = "https://mail.google.com/mail/#settings/fwdandpop";
const VENMO_FILTER = "https://mail.google.com/mail/#create-filter/from=venmo%40venmo.com&subject=%22paid%20you%22";
const WELLS_FARGO = ZELLE_BANKS[0];
const ZELLE_FILTER = `https://mail.google.com/mail/#create-filter/from=${encodeURIComponent(WELLS_FARGO.sender)}&subject=${encodeURIComponent(`"${WELLS_FARGO.subject}"`)}`;

export default function PayAccountSetup({ loaderData: d }: Route.ComponentProps) {
  const w = useTeamWords();
  const base = teamPath(d.teamCode, "finances");
  const { account } = d;
  const zelle = account.provider === "zelle";
  const label = PROVIDER_LABELS[account.provider];
  const shown = accountLabel(account);
  const working = Boolean(d.lastPayment || d.lastEmailAt);

  // Gmail's code and the first payment arrive by email: check every few
  // seconds while this page is open and waiting for one
  const revalidator = useRevalidator();
  const waiting = !working && Boolean(d.address);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && revalidator.state === "idle") revalidator.revalidate();
    }, 5000);
    return () => clearInterval(timer);
  }, [waiting, revalidator]);

  return (
    <Page width="narrow">
      <PageHeader
        back={{ to: base, label: "Finances" }}
        title={`${label} ${shown}`}
        description={
          zelle
            ? `Your bank emails you every time someone sends you money with Zelle. Have your inbox forward those emails here, and each payment shows up in Finances matched to its ${w.family}, ready to record with one tap.`
            : `Venmo emails you every time someone pays you. Have your inbox forward those emails here, and each payment shows up in Finances matched to its ${w.family}, ready to record with one tap.`
        }
      />

      {!d.address ? (
        <div className="space-y-6">
          <Alert tone="warning">Email isn't set up on this server, so there's no address to forward to. {w.Families} still see this account when they pay.</Alert>
          <AccountDetails account={account} formKey={d.formKey} />
        </div>
      ) : (
        <div className="space-y-6">
          {working ? (
            <Alert tone="success" className="flex items-start gap-2">
              <CheckCircle size={20} weight="fill" className="mt-px shrink-0" />
              <span>
                It's working.{" "}
                {d.lastPayment
                  ? `The last payment was ${formatCents(d.lastPayment.cents)} from ${d.lastPayment.payerName}, ${shortDate(d.lastPayment.createdAt)}.`
                  : `A ${zelle ? "Zelle" : "Venmo"} email arrived ${shortDate(d.lastEmailAt!)}.`}{" "}
                New ones show up under Payments to confirm.
              </span>
            </Alert>
          ) : null}

          <Card className="p-5">
            <h2 className="font-semibold">This account's forwarding address</h2>
            <p className="mt-1 text-sm text-muted">
              {zelle
                ? `Forward your bank's "you received money with Zelle" emails here. Other emails from your bank are ignored and not kept.`
                : "Forward Venmo's payment emails here. Only emails from Venmo count: anything else sent to it is ignored."}
            </p>
            <CopyField text={d.address} />
          </Card>

          <section>
            <h2 className="mb-3 font-semibold">Set it up in Gmail</h2>
            <p className="mb-4 text-sm text-muted">
              {zelle
                ? `Do this in the Gmail account your ${WELLS_FARGO.name} alerts go to. It takes about two minutes, on a computer.`
                : `Do this in the Gmail account your Venmo emails go to (${shown}'s). It takes about two minutes, on a computer.`}
            </p>
            <ol className="space-y-3">
              <Step n={1} title="Add the address as a forwarding address">
                <p>
                  Open Gmail's forwarding settings, click <b>Add a forwarding address</b>, paste the address above, then <b>Next</b>, <b>Proceed</b> and <b>OK</b>.
                </p>
                <ExternalLink href={GMAIL_FORWARDING}>Open forwarding settings</ExternalLink>
              </Step>

              <Step n={2} title="Enter Gmail's confirmation code">
                <p>Gmail emails a code to the address to check it's yours. It shows up right here:</p>
                {d.gmailCode ? (
                  <div className="mt-3 rounded-xl bg-primary-soft p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary-ink">Gmail's code</p>
                    <CopyField text={d.gmailCode.code} large />
                    {d.gmailCode.from && <p className="mt-1 text-xs text-muted">Asked for by {d.gmailCode.from}, {shortDate(d.gmailCode.receivedAt)}</p>}
                  </div>
                ) : (
                  <p className="mt-3 flex items-center gap-2 rounded-xl bg-surface-2 p-4 text-sm text-muted">
                    <EnvelopeSimple size={18} className="shrink-0" />
                    Waiting for Gmail's email. This page checks on its own.
                  </p>
                )}
                {d.otherEmail && (
                  <div className="mt-3 rounded-xl bg-surface-2 p-4 text-sm">
                    <p className="font-semibold">Latest email to this address</p>
                    <p className="text-muted">
                      From {d.otherEmail.fromEmail}, {shortDate(d.otherEmail.receivedAt)}: {d.otherEmail.subject}
                    </p>
                    <p className="mt-2 whitespace-pre-line break-words text-ink">{d.otherEmail.text}</p>
                  </div>
                )}
                <p className="mt-3">
                  Back in Gmail's forwarding settings, paste the code, click <b>Verify</b>, then leave <b>Disable forwarding</b> selected and <b>Save Changes</b>. The filter in the next step forwards only {zelle ? "the Zelle emails" : "Venmo's payment emails"}, never the rest of your mail.
                </p>
              </Step>

              {zelle ? (
                <Step n={3} title="Forward the Zelle emails">
                  <p>
                    Open the filter below. Gmail fills in <b>From: {WELLS_FARGO.sender}</b> and <b>Subject: "{WELLS_FARGO.subject}"</b>, with the quotes, so only money sent to you matches, not your own payments or other alerts. Click <b>Create filter</b>, tick <b>Forward it to</b>, pick the address above, and click <b>Create filter</b> again.
                  </p>
                  <ExternalLink href={ZELLE_FILTER}>Open the filter</ExternalLink>
                  <p className="mt-2 text-xs text-muted">
                    If it opens without the filter, click the sliders at the right of Gmail's search bar and fill in those two boxes yourself, quotes included.
                  </p>
                </Step>
              ) : (
                <Step n={3} title="Forward Venmo's payment emails">
                  <p>
                    Open the filter below. Gmail fills in <b>From: venmo@venmo.com</b> and <b>Subject: "paid you"</b>, with the quotes, so only payments to you match, not the ones you send. Click <b>Create filter</b>, tick <b>Forward it to</b>, pick the address above, and click <b>Create filter</b> again.
                  </p>
                  <ExternalLink href={VENMO_FILTER}>Open the filter</ExternalLink>
                  <p className="mt-2 text-xs text-muted">
                    If it opens without the filter, click the sliders at the right of Gmail's search bar and fill in those two boxes yourself, quotes included.
                  </p>
                </Step>
              )}

              <Step n={4} title="That's it">
                <p>
                  The next time someone {zelle ? `sends ${shown} money with Zelle` : `pays ${shown}`}, it appears on Finances under Payments to confirm, matched by the invoice number or ref code in their {zelle ? "memo" : "Venmo note"}
                  {zelle ? `, or by their name when it's a ${w.parent}'s` : ""}. Check it and tap <b>Record it</b>. Nothing is recorded until you do, and Undo in Recent activity puts it back.
                </p>
                {!working && <p className="mt-2 text-muted">To try it now, have someone send you $1 {zelle ? "with Zelle" : "on Venmo"}.</p>}
              </Step>
            </ol>
          </section>

          <Card className="space-y-3 p-5 text-sm">
            <h2 className="font-semibold">Good to know</h2>
            {zelle ? (
              <>
                <p>
                  <b>Built for {WELLS_FARGO.name}.</b> Another bank's Zelle emails often work too: forward the ones that say someone sent you money, and if they read like "Pat Rivera sent you $85.00", they show up here. We can only confirm {WELLS_FARGO.name}'s really came from the bank, so others come with a reminder to check your account before you record them.
                </p>
                <p>
                  <b>{w.Families} have to type the memo.</b> Zelle has no link that fills it in, so the {w.kind === "adult" ? "app" : "family app"} and the pay link show the memo to copy. Without one, a payment from a {w.parent}'s own name is still matched, and next time that person pays, it remembers them.
                </p>
                <p>
                  <b>Every Zelle payment to this account is forwarded</b>, team or not, and everyone on the team's staff sees it under Payments to confirm, with the sender's name, amount and memo. Dismiss any that aren't for the team.
                </p>
              </>
            ) : (
              <>
                <p>
                  <b>Work or school Gmail?</b> Your admin may block forwarding outside the organization. If Gmail won't add the address, or the code never shows up, put a personal email on your Venmo account instead.
                </p>
                <p>
                  <b>Not Gmail?</b> Outlook, iCloud and Yahoo can do the same with a rule: emails from venmo@venmo.com whose subject contains "paid you", forwarded to the address above. If they send a confirmation, it shows up in step 2.
                </p>
                <p>
                  <b>Every payment to {shown} is forwarded</b>, team or not, and everyone on the team's staff sees it under Payments to confirm, with the payer's name, amount and note. Dismiss any that aren't for the team. If you also use this Venmo for personal payments, a separate Venmo for the team keeps those private.
                </p>
                <p>
                  <b>When the note doesn't say who it's from</b> (someone typed their own), the payment still shows up, and you pick the {w.family}. Next time that person pays, it remembers them.
                </p>
              </>
            )}
          </Card>

          <AccountDetails account={account} formKey={d.formKey} />
        </div>
      )}
    </Page>
  );
}

// Fix a typo in the account, or stop showing it to families
function AccountDetails({ account, formKey }: { account: { provider: "venmo" | "zelle"; handle: string; name: string | null }; formKey: string }) {
  const w = useTeamWords();
  const remove = useFetcher();
  const [confirming, setConfirming] = useState(false);
  const zelle = account.provider === "zelle";
  return (
    <Card className="p-5">
      <h2 className="mb-3 font-semibold">Account details</h2>
      <LedgerForm intent="update" formKey={`${formKey}-details`} submitLabel="Save">
        <div>
          <label htmlFor="handle" className={labelClass}>{zelle ? "Zelle email or phone" : "Venmo username"}</label>
          <input id="handle" name="handle" defaultValue={account.handle} autoCapitalize="off" autoCorrect="off" spellCheck={false} className={inputClass} required />
        </div>
        {zelle && (
          <div>
            <label htmlFor="name" className={labelClass}>Name on the account (optional)</label>
            <input id="name" name="name" defaultValue={account.name ?? ""} className={inputClass} />
            <p className={hintClass}>Zelle shows {w.families} this name before they send, so they know it's you.</p>
          </div>
        )}
      </LedgerForm>
      <div className="mt-4 border-t border-line pt-4 text-sm">
        {confirming ? (
          <remove.Form method="post" className="space-y-3">
            <input type="hidden" name="_action" value="remove" />
            <p>
              {w.Families} stop seeing it when they pay. Payments already recorded stay as they are. Turn off the Gmail filter too, or its emails will still arrive and be ignored.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={buttonClass({ variant: "danger", size: "sm" })} disabled={remove.state !== "idle"}>
                Remove it
              </button>
              <button type="button" onClick={() => setConfirming(false)} className={buttonClass({ variant: "secondary", size: "sm" })}>
                Keep it
              </button>
            </div>
          </remove.Form>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="tap font-semibold text-muted hover:text-danger">
            Remove this account
          </button>
        )}
      </div>
    </Card>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li>
      <Card className="flex gap-4 p-5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary-ink">{n}</span>
        <div className="min-w-0 flex-1 text-sm">
          <h3 className="mb-1 font-semibold text-ink">{title}</h3>
          {children}
        </div>
      </Card>
    </li>
  );
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "secondary", size: "sm", className: "mt-3" })}>
      {children}
      <ArrowSquareOut size={16} />
    </a>
  );
}

function CopyField({ text, large = false }: { text: string; large?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className={cx(
        "mt-3 flex w-full items-center justify-between gap-3 rounded-xl bg-surface px-4 py-3 text-left font-mono font-semibold text-ink ring-1 ring-field hover:ring-primary",
        large ? "text-2xl tracking-widest" : "text-sm break-all"
      )}
    >
      <span className="min-w-0">{text}</span>
      <span className="flex shrink-0 items-center gap-1 font-sans text-xs font-semibold text-primary">
        {copied ? <CheckCircle size={16} weight="fill" className="text-success" /> : <Copy size={16} />}
        {copied ? "Copied" : "Copy"}
      </span>
    </button>
  );
}

function shortDate(iso: string) {
  const date = new Date(iso.includes("T") || iso.includes(" ") ? iso.replace(" ", "T") + (iso.endsWith("Z") || iso.includes("+") ? "" : "Z") : `${iso}T12:00:00`);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
