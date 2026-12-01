import type { Route } from "./+types/team.rsvps.remind";
import { useMemo, useState } from "react";
import { Form, Link, data, redirect, useNavigation } from "react-router";
import { getUser } from "~/utils/auth.server";
import { requireTeamAccess, teamIdFromCode } from "~/utils/team-access.server";
import { getTeamEvent } from "~/utils/schedule.server";
import { parseId } from "~/utils/ids";
import { teamPath } from "~/utils/team-path";
import { todayISO } from "~/utils/dates";
import { useTeamWords } from "~/hooks/useTeamWords";
import { coachFromAddress, isEmailConfigured, isFamilyDeliveryRedirected } from "~/utils/email.server";
import { MAX_BODY, MAX_SUBJECT } from "~/utils/announcements";
import { remindWaiting, reminderDefaults, sendReminderTest, waitingFamilies, type WaitingFamily } from "~/utils/event-reminders.server";
import { teamWords } from "~/utils/team-words";
import { teamKindById } from "~/utils/team-access.server";
import { Alert, Button, Card, Page, PageHeader, cx, hintClass, inputClass, labelClass } from "~/components/ui";
import { BellRinging, CheckCircle, EnvelopeSimple, PaperPlaneTilt, Warning } from "@phosphor-icons/react";

async function load(request: Request, params: { teamCode: string; eventType: string; eventId: string }) {
  const user = await getUser(request);
  const teamId = await teamIdFromCode(params.teamCode);
  const { team } = await requireTeamAccess(teamId, user.id);
  const event = await getTeamEvent(teamId, params.eventType, parseId(params.eventId));
  if (!event) throw new Response("Event not found", { status: 404 });
  return { user, teamId, team, event, open: !event.cancelled && event.date >= todayISO() };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { user, teamId, team, event, open } = await load(request, params);
  const { families, unreachable } = await waitingFamilies(teamId, event);
  return data({
    event,
    open,
    team: { code: team.code, name: team.name, kind: team.kind },
    families,
    unreachable,
    defaults: reminderDefaults(event),
    from: coachFromAddress(user, team).header,
    emailConfigured: isEmailConfigured(),
    redirectedTo: isFamilyDeliveryRedirected() ? user.email : null,
  });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { user, teamId, team, event, open } = await load(request, params);
  const formData = await request.formData();
  const intent = formData.get("_action");
  const subject = String(formData.get("subject") ?? "").trim().slice(0, MAX_SUBJECT);
  const body = String(formData.get("body") ?? "").trim().slice(0, MAX_BODY);
  // Same origin the task reminders use: APP_URL when set, else this request's
  const origin = process.env.APP_URL?.replace(/\/$/, "") || new URL(request.url).origin;

  if (!subject || !body) return data({ error: "Add a subject and a message.", tested: false }, { status: 400 });

  if (intent === "test") {
    if (!isEmailConfigured()) return data({ error: "Email isn't set up on this server.", tested: false }, { status: 503 });
    const result = await sendReminderTest({ teamId, coach: user, origin, event, subject, body });
    return data(result.sent ? { error: null, tested: true } : { error: result.error ?? "The test didn't send.", tested: false });
  }

  if (intent !== "send") return data({ error: "Unknown action", tested: false }, { status: 400 });
  if (!open) return data({ error: "This event is over or cancelled.", tested: false }, { status: 400 });

  const push = formData.get("push") === "1";
  const email = formData.get("email") === "1";
  const familyEmails = formData.getAll("family").map(String);
  if (!push && !email) return data({ error: "Pick the app, email or both.", tested: false }, { status: 400 });
  if (email && !isEmailConfigured()) return data({ error: "Email isn't set up on this server, so pick the app.", tested: false }, { status: 503 });
  if (familyEmails.length === 0) return data({ error: `Pick at least one ${teamWords(await teamKindById(teamId)).family}.`, tested: false }, { status: 400 });

  const counts = await remindWaiting({ teamId, origin, event, coach: user, subject, body, push, email, familyEmails });
  if (counts.messaged === 0) {
    return data({ error: "None of those families are still waiting on this event.", tested: false }, { status: 400 });
  }
  return redirect(`${teamPath(team.code, `rsvps/${event.type}/${event.id}`)}?reminded=${counts.messaged}&failed=${counts.failed}`);
}

export function meta({}: Route.MetaArgs) {
  return [{ title: "Remind - BenchTalk" }];
}

export default function RemindNoReply({ loaderData, actionData, params }: Route.ComponentProps) {
  const { event, open, team, families, unreachable, defaults, from, emailConfigured, redirectedTo } = loaderData;
  const w = useTeamWords();
  const navigation = useNavigation();
  const busy = navigation.state === "submitting" ? String(navigation.formData?.get("_action")) : null;
  const eventPath = `${teamPath(team)}/rsvps/${event.type}/${event.id}`;

  const [picked, setPicked] = useState<Set<string>>(() => new Set(families.map((f) => f.email)));
  const [push, setPush] = useState(families.some((f) => f.onApp));
  const [email, setEmail] = useState(emailConfigured);
  const [confirming, setConfirming] = useState(false);

  const selected = useMemo(() => families.filter((f) => picked.has(f.email)), [families, picked]);
  const selectedOnApp = selected.filter((f) => f.onApp).length;
  const reachable = push || email;

  const toggle = (f: WaitingFamily, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(f.email);
    else next.delete(f.email);
    setPicked(next);
  };

  if (!open) {
    return (
      <Page width="narrow">
        <PageHeader back={{ to: eventPath, label: "Back to the event" }} title="Remind" />
        <Alert tone="warning">This {event.type} is {event.cancelled ? "cancelled" : "over"}, so there's nothing to remind about.</Alert>
      </Page>
    );
  }

  return (
    <Page width="narrow">
      <PageHeader back={{ to: eventPath, label: "Back to the event" }} title={`Remind who hasn't answered`} description={event.type === "game" ? event.title : "Practice"} />

      {!emailConfigured && <Alert className="mb-4">Email isn't set up on this server, so only the app can be used.</Alert>}
      {redirectedTo && (
        <Alert tone="warning" className="mb-4">
          Test mode (not production): every {w.family}'s email goes to <strong>{redirectedTo}</strong> instead. Set EMAIL_DELIVER_TO_FAMILIES=true to send for real outside production.
        </Alert>
      )}
      {actionData?.error && <Alert className="mb-4">{actionData.error}</Alert>}
      {actionData?.tested && <Alert tone="success" className="mb-4">Test sent to your inbox. It's how {w.families} will see it.</Alert>}

      {families.length === 0 ? (
        <Alert>
          {unreachable.length > 0
            ? `Nobody can be reached from here: no contact email on file for ${unreachable.join(", ")}.`
            : `Everyone on this ${event.type === "game" ? "game" : "practice"} has answered.`}
        </Alert>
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
                    <input
                      type="checkbox"
                      name="family"
                      value={f.email}
                      checked={picked.has(f.email)}
                      onChange={(e) => toggle(f, e.target.checked)}
                     
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{f.label}</span>
                      <span className="block truncate text-xs text-muted">
                        Waiting: {f.waitingNames.join(", ")}
                        {!f.onApp && " · not on the app"}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {unreachable.length > 0 && (
              <p className={hintClass}>
                No contact email on file for {unreachable.join(", ")}, so they can't be reached from here. Add one on the{" "}
                <Link to={`${teamPath(team)}/${team.kind === "adult" ? "roster" : "contacts"}`} className="font-medium text-primary hover:underline">
                  {team.kind === "adult" ? "Roster" : "Contacts"}
                </Link>
                .
              </p>
            )}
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
              <input
                type="checkbox"
                name="email"
                value="1"
                checked={email}
                disabled={!emailConfigured}
                onChange={(e) => setEmail(e.target.checked)}
               
              />
              <span className="flex items-center gap-2 text-sm">
                <EnvelopeSimple size={18} className="text-muted" />
                An email <span className="tabular text-muted">({selected.length})</span>
              </span>
            </label>
            <p className={hintClass}>
              Every {w.family} gets the message in their thread with you, so their reply comes back to you.{email ? ` Emails come from ${from}.` : ""}
            </p>
          </Card>

          <Card className="space-y-4 p-5">
            <div>
              <label htmlFor="subject" className={labelClass}>Subject</label>
              <input id="subject" name="subject" required maxLength={MAX_SUBJECT} defaultValue={defaults.subject} className={inputClass} />
            </div>
            <div>
              <label htmlFor="body" className={labelClass}>Message</label>
              <textarea
                id="body"
                name="body"
                required
                rows={8}
                maxLength={MAX_BODY}
                defaultValue={defaults.body}
                className={cx(inputClass, "h-auto min-h-40 py-2.5 leading-relaxed")}
              />
              <p className={hintClass}>Each {w.family} gets this in their thread{email ? " and by email" : ""}.</p>
            </div>
          </Card>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button type="submit" name="_action" value="test" variant="secondary" disabled={busy !== null || !emailConfigured}>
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
        </Form>
      )}
    </Page>
  );
}
