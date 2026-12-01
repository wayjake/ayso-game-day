import type { Route } from "./+types/team.tasks.remind";
import { useMemo, useState } from "react";
import { Form, data, redirect, useNavigation } from "react-router";
import { getUser } from "~/utils/auth.server";
import { requireTeamAccess, teamIdFromCode, teamKindById } from "~/utils/team-access.server";
import { teamPath } from "~/utils/team-path";
import { teamWords } from "~/utils/team-words";
import { useTeamWords } from "~/hooks/useTeamWords";
import { coachFromAddress, isEmailConfigured, isFamilyDeliveryRedirected } from "~/utils/email.server";
import { MAX_BODY, MAX_SUBJECT } from "~/utils/announcements";
import { openTaskFamilies, remindTasks, sendTaskReminderTest } from "~/utils/task-reminders.server";
import { Alert, Button, Card, Page, PageHeader, cx, hintClass, inputClass, labelClass } from "~/components/ui";
import { BellRinging, CheckCircle, EnvelopeSimple, ListChecks, PaperPlaneTilt, Warning } from "@phosphor-icons/react";

function appOrigin(request: Request) {
  return process.env.APP_URL?.replace(/\/$/, "") || new URL(request.url).origin;
}

const DEFAULT_SUBJECT = "Still to do";
const DEFAULT_BODY = "Hi everyone,\n\nThese are still open. Tap one to see it, or open your to do list to tick things off when they're done.\n\nThanks!";

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await getUser(request);
  const teamId = await teamIdFromCode(params.teamCode);
  const { team } = await requireTeamAccess(teamId, user.id);
  const families = (await openTaskFamilies(teamId)).map((f) => ({
    email: f.email,
    label: f.label,
    onApp: f.onApp,
    tasks: f.tasks.map((t) => (t.kidNames.length > 0 ? `${t.title} (${t.kidNames.join(", ")})` : t.title)),
    more: Math.max(0, f.tasks.length - 3),
  }));
  return data({
    team: { code: team.code, name: team.name, kind: team.kind },
    families,
    defaults: { subject: DEFAULT_SUBJECT, body: DEFAULT_BODY },
    from: coachFromAddress(user, team).header,
    emailConfigured: isEmailConfigured(),
    redirectedTo: isFamilyDeliveryRedirected() ? user.email : null,
  });
}

export async function action({ request, params }: Route.ActionArgs) {
  const user = await getUser(request);
  const teamId = await teamIdFromCode(params.teamCode);
  const { team } = await requireTeamAccess(teamId, user.id);
  const w = teamWords(await teamKindById(teamId));
  const formData = await request.formData();
  const intent = formData.get("_action");
  const subject = String(formData.get("subject") ?? "").trim().slice(0, MAX_SUBJECT);
  const body = String(formData.get("body") ?? "").trim().slice(0, MAX_BODY);
  const familyEmails = formData.getAll("family").map((e) => String(e).trim().toLowerCase());

  if (!subject || !body) return data({ error: "Add a subject and a message.", tested: false }, { status: 400 });

  if (intent === "test") {
    if (!isEmailConfigured()) return data({ error: "Email isn't set up on this server.", tested: false }, { status: 503 });
    const open = await openTaskFamilies(teamId);
    const sample = open.find((f) => familyEmails.includes(f.email)) ?? open[0];
    if (!sample) return data({ error: `No ${w.families} have anything open.`, tested: false }, { status: 400 });
    const result = await sendTaskReminderTest({ teamId, coach: user, origin: appOrigin(request), subject, body, sample });
    return data(result.sent ? { error: null, tested: true } : { error: result.error ?? "The test didn't send.", tested: false });
  }

  if (intent !== "send") return data({ error: "Unknown action", tested: false }, { status: 400 });

  const push = formData.get("push") === "1";
  const email = formData.get("email") === "1";
  if (!push && !email) return data({ error: "Pick the app, email or both.", tested: false }, { status: 400 });
  if (email && !isEmailConfigured()) return data({ error: "Email isn't set up on this server, so pick the app.", tested: false }, { status: 503 });
  if (familyEmails.length === 0) return data({ error: `Pick at least one ${w.family}.`, tested: false }, { status: 400 });

  const counts = await remindTasks({ teamId, coach: user, origin: appOrigin(request), subject, body, push, email, familyEmails });
  if (counts.messaged === 0) return data({ error: `None of those ${w.families} have anything open now.`, tested: false }, { status: 400 });
  return redirect(`${teamPath(team.code, "tasks")}?reminded=${counts.messaged}&failed=${counts.failed}`);
}

export function meta({}: Route.MetaArgs) {
  return [{ title: "Remind about tasks - BenchTalk" }];
}

export default function RemindTasks({ loaderData, actionData, params }: Route.ComponentProps) {
  const { team, families, defaults, from, emailConfigured, redirectedTo } = loaderData;
  const w = useTeamWords();
  const navigation = useNavigation();
  const busy = navigation.state === "submitting" ? String(navigation.formData?.get("_action")) : null;
  const tasksPath = teamPath(params.teamCode, "tasks");

  const [picked, setPicked] = useState<Set<string>>(() => new Set(families.map((f) => f.email)));
  const [push, setPush] = useState(families.some((f) => f.onApp));
  const [email, setEmail] = useState(emailConfigured);
  const [confirming, setConfirming] = useState(false);

  const selected = useMemo(() => families.filter((f) => picked.has(f.email)), [families, picked]);
  const selectedOnApp = selected.filter((f) => f.onApp).length;
  const reachable = push || email;
  const toggle = (email: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(email);
    else next.delete(email);
    setPicked(next);
  };

  return (
    <Page width="narrow">
      <PageHeader back={{ to: tasksPath, label: "Tasks" }} title="Remind about tasks" description="Families with something still open" />

      {!emailConfigured && <Alert className="mb-4">Email isn't set up on this server, so only the app can be used.</Alert>}
      {redirectedTo && (
        <Alert tone="warning" className="mb-4">
          Test mode (not production): every {w.family}'s email goes to <strong>{redirectedTo}</strong> instead. Set EMAIL_DELIVER_TO_FAMILIES=true to send for real outside production.
        </Alert>
      )}
      {actionData?.error && <Alert className="mb-4">{actionData.error}</Alert>}
      {actionData?.tested && <Alert tone="success" className="mb-4">Test sent to your inbox. It's how {w.families} will see it.</Alert>}

      {families.length === 0 ? (
        <Alert>Nothing is still open for any {w.family}.</Alert>
      ) : (
        <Form method="post" className="space-y-6" onSubmit={() => setConfirming(false)}>
          <Card className="p-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className={labelClass}>Who</p>
              <button
                type="button"
                onClick={() => setPicked(picked.size === families.length ? new Set() : new Set(families.map((f) => f.email)))}
                className="min-h-11 px-1 text-sm font-medium text-primary hover:underline"
              >
                {picked.size === families.length ? "Clear all" : "Select all"}
              </button>
            </div>
            <ul className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
              {families.map((f) => (
                <li key={f.email}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface-2">
                    <input type="checkbox" name="family" value={f.email} checked={picked.has(f.email)} onChange={(e) => toggle(f.email, e.target.checked)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{f.label}</span>
                      <span className="block truncate text-xs text-muted">
                        {f.tasks.length} open: {f.tasks.slice(0, 3).join(", ")}
                        {f.more > 0 && ` and ${f.more} more`}
                        {!f.onApp && " · not on the app"}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-3 p-5">
            <p className={labelClass}>How</p>
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" name="push" value="1" checked={push} onChange={(e) => setPush(e.target.checked)} />
              <span className="flex items-center gap-2 text-sm">
                <BellRinging size={18} className="text-muted" />
                A notification in the app <span className="tabular text-muted">({selectedOnApp})</span>
              </span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" name="email" value="1" checked={email} disabled={!emailConfigured} onChange={(e) => setEmail(e.target.checked)} />
              <span className="flex items-center gap-2 text-sm">
                <EnvelopeSimple size={18} className="text-muted" />
                An email <span className="tabular text-muted">({selected.length})</span>
              </span>
            </label>
            <p className={hintClass}>
              Each {w.family} gets a card in their thread with you that lists their open tasks and opens each one. The card works for families who aren't on the app.
              {email ? ` Emails come from ${from}, with the same list and a link to their to do page.` : ""}
            </p>
          </Card>

          <Card className="space-y-4 p-5">
            <div>
              <label htmlFor="subject" className={labelClass}>Subject</label>
              <input id="subject" name="subject" required maxLength={MAX_SUBJECT} defaultValue={defaults.subject} className={inputClass} />
            </div>
            <div>
              <label htmlFor="body" className={labelClass}>Message</label>
              <textarea id="body" name="body" required rows={6} maxLength={MAX_BODY} defaultValue={defaults.body} className={cx(inputClass, "h-auto min-h-32 py-2.5 leading-relaxed")} />
              <p className={hintClass}>The task list goes under this message, in the card and {email ? "in the email" : "in the thread"}.</p>
            </div>
          </Card>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button type="submit" name="_action" value="test" variant="secondary" disabled={busy !== null || !emailConfigured || selected.length === 0}>
              <EnvelopeSimple size={18} />
              {busy === "test" ? "Sending test…" : "Send a test to me"}
            </Button>

            {confirming ? (
              <div className="flex items-center gap-2 rounded-xl bg-warning-soft p-2 pl-3">
                <Warning size={18} className="shrink-0 text-warning" />
                <span className="text-sm font-medium">Send to {selected.length} now?</span>
                <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>Cancel</Button>
                <Button type="submit" name="_action" value="send" size="sm" disabled={busy !== null}>
                  {busy === "send" ? "Sending…" : "Send"}
                </Button>
              </div>
            ) : (
              <Button
                disabled={selected.length === 0 || !reachable || busy !== null}
                onClick={(e) => {
                  const form = e.currentTarget.form;
                  if (form && !form.reportValidity()) return;
                  setConfirming(true);
                }}
              >
                <PaperPlaneTilt size={18} />
                Send to {selected.length} {selected.length === 1 ? w.family : w.families}
              </Button>
            )}
          </div>
          {busy === "send" && (
            <p className="flex items-center justify-end gap-1.5 text-sm text-muted">
              <CheckCircle size={16} /> Sending. This takes a few seconds.
            </p>
          )}
          <p className="flex items-center justify-end gap-1.5 text-xs text-subtle">
            <ListChecks size={14} /> Tasks stay as they are until families tick them off.
          </p>
        </Form>
      )}
    </Page>
  );
}
