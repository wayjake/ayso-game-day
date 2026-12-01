import { db, teams, type User } from "~/db";
import { eq } from "drizzle-orm";
import { getEventRsvps, getTeamPlayers } from "~/utils/schedule.server";
import { listFamilies } from "~/utils/parent-invites.server";
import { familyLabel } from "~/utils/announcements.server";
import { coachMessageEmail, getOrCreateFamilyConversation, postMessage, preview } from "~/utils/messages.server";
import { sendPush } from "~/utils/push.server";
import { coachFromAddress, escapeHtml, sendEmail } from "~/utils/email.server";
import { teamKindOf } from "~/utils/team-words";
import { eventDayPhrase, eventPhrase, type ScheduleEvent } from "~/utils/schedule";
import { arrivePhrase } from "~/utils/arrival";
import { formatGameTime } from "~/utils/dates";
import { emailColors } from "~/utils/email-colors";
import { eventAnchor, rsvpCtaHref, rsvpCtaLabel } from "~/utils/rsvp-cta";

// "Remind who hasn't answered": families with a player on the event's day who
// has no answer yet. Each family gets its own private thread with the sender
// (a copy of the message, so their reply comes back to it), an email if chosen
// (threaded, so replies land there too), and an app notification if chosen.

export type WaitingFamily = {
  email: string;
  label: string;
  /** First names of the kids still waiting */
  waitingNames: string[];
  onApp: boolean;
  userIds: string[];
};

export async function waitingFamilies(teamId: string, event: ScheduleEvent) {
  const [team] = await db.select({ kind: teams.kind }).from(teams).where(eq(teams.id, teamId)).limit(1);
  const players = await getTeamPlayers(teamId, { on: event.date });
  const answered = new Set((await getEventRsvps(event.type, event.id)).map((a) => a.playerId));
  const waiting = players.filter((p) => !answered.has(p.id));
  const waitingIds = new Set(waiting.map((p) => p.id));

  const families: WaitingFamily[] = [];
  const reachable = new Set<string>();
  for (const family of await listFamilies(null, teamId)) {
    const kids = family.kids.filter((k) => waitingIds.has(k.id));
    if (kids.length === 0) continue;
    kids.forEach((k) => reachable.add(k.id));
    families.push({
      email: family.email,
      label: familyLabel(family, teamKindOf(team?.kind)),
      waitingNames: kids.map((k) => k.name.split(" ")[0]),
      onApp: family.status === "joined",
      userIds: family.userIds,
    });
  }

  // Waiting players no family on the team can be reached through (no contact email)
  const unreachable = waiting.filter((p) => !reachable.has(p.id)).map((p) => p.name);
  return { families, unreachable };
}

// Replies to the email aren't read as answers (they land in the thread as
// messages), so the words point at the app, where the answer is recorded.
export function reminderDefaults(event: ScheduleEvent) {
  const time = event.time ? ` at ${formatGameTime(event.time)}` : "";
  return {
    subject: `Can you make ${eventPhrase(event)} ${eventDayPhrase(event.date)}?`,
    body: `Hi everyone,\n\nWe haven't heard whether you can make ${eventPhrase(event)} ${eventDayPhrase(event.date)}${time}.${arrivePhrase(event.time, event.arriveMinutes)}\n\nOpen your schedule in the BenchTalk app and tap Yes, No or Maybe so the coaches can plan.`,
  };
}

// The button under the words in a reminder email: the family's own link (see
// rsvp-cta.ts). The app's copy of the reminder is the same words without it.
export function rsvpEmailExtra(origin: string, event: ScheduleEvent, family: { email: string; onApp: boolean }) {
  const href = rsvpCtaHref(origin, event, family);
  const label = rsvpCtaLabel(family.onApp);
  return {
    text: `${label}: ${href}`,
    html: `<p style="margin:20px 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:${emailColors.primary};color:${emailColors.onPrimary};text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">${escapeHtml(label)}</a></p>`,
  };
}

// A preview to the coach's own inbox, in the same shape the families get
export async function sendReminderTest({
  teamId,
  coach,
  origin,
  event,
  subject,
  body,
}: {
  teamId: string;
  coach: User;
  origin: string;
  event: ScheduleEvent;
  subject: string;
  body: string;
}) {
  const [team] = await db.select({ name: teams.name, code: teams.code }).from(teams).where(eq(teams.id, teamId)).limit(1);
  const teamName = team?.name ?? "Team";
  const coachName = coach.name?.trim() || "Your coach";
  const extra = rsvpEmailExtra(origin, event, { email: coach.email, onApp: true });
  return sendEmail({
    from: coachFromAddress(coach, { code: team?.code ?? "", name: teamName }).header,
    to: coach.email,
    subject: `[Test] ${subject}`,
    ...coachMessageEmail(body, coachName, teamName, extra),
  });
}

export async function remindWaiting({
  teamId,
  origin,
  event,
  coach,
  subject,
  body,
  push,
  email,
  familyEmails,
}: {
  teamId: string;
  /** The app's address, for the links in the email and the push (no trailing slash) */
  origin: string;
  event: ScheduleEvent;
  coach: User;
  subject: string;
  body: string;
  push: boolean;
  email: boolean;
  /** The families ticked on the form; checked against who is still waiting now */
  familyEmails: string[];
}) {
  const [team] = await db.select({ name: teams.name }).from(teams).where(eq(teams.id, teamId)).limit(1);
  const teamName = team?.name ?? "Team";
  const { families } = await waitingFamilies(teamId, event);
  const wanted = new Set(familyEmails.map((e) => e.trim().toLowerCase()));
  const chosen = families.filter((f) => wanted.has(f.email));

  const counts = { messaged: 0, emailed: 0, pushed: 0, failed: 0 };
  const pushed = new Set<string>();

  const sendTo = async (family: WaitingFamily) => {
    const conversation = await getOrCreateFamilyConversation(teamId, family.email, family.userIds[0] ?? null, coach.id);
    const message = await postMessage(conversation, coach, body, {
      notice: true,
      email,
      emailSubject: subject,
      emailExtra: email ? rsvpEmailExtra(origin, event, family) : null,
    });
    if (!message) {
      counts.failed++;
      return;
    }
    counts.messaged++;
    if (email) {
      if (message.emailError) counts.failed++;
      else counts.emailed++;
    }
    if (push) {
      const userIds = family.userIds.filter((id) => !pushed.has(id) && id !== coach.id);
      if (userIds.length) {
        userIds.forEach((id) => pushed.add(id));
        counts.pushed++;
        await sendPush(userIds, "team", {
          title: `${teamName} · ${subject}`,
          body: preview(body, 180),
          url: `/family#${eventAnchor(event)}`,
          tag: `remind-${event.key}`,
        });
      }
    }
  };

  // A few at a time: each is a couple of queries and an email
  for (let i = 0; i < chosen.length; i += 4) {
    await Promise.all(chosen.slice(i, i + 4).map(sendTo));
  }
  return counts;
}
