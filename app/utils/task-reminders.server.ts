import { db, teams, type User } from "~/db";
import { eq } from "drizzle-orm";
import { listFamilies, type Family } from "~/utils/parent-invites.server";
import { familyLabel } from "~/utils/announcements.server";
import { coachMessageEmail, getOrCreateFamilyConversation, postMessage, preview } from "~/utils/messages.server";
import { sendPush } from "~/utils/push.server";
import { coachFromAddress, escapeHtml, sendEmail } from "~/utils/email.server";
import { teamKindOf } from "~/utils/team-words";
import { familyTaskToken, tasksForTokenFamily } from "~/utils/tasks.server";
import type { FamilyTask } from "~/utils/tasks.server";
import { dueLabel } from "~/utils/tasks";
import { todayISO } from "~/utils/dates";
import { MAX_TASK_NOTICE_ITEMS, type TaskNotice } from "~/utils/task-notice";
import { emailColors } from "~/utils/email-colors";

// "Round up what's still to do": families with a task still open (not waiting
// on a coach). Each gets the message in their thread with you, with a card that
// lists their open tasks and links to each one, and an email if chosen. The
// email carries the same list with links to the family's to do page (no login).

export type OpenFamily = {
  email: string;
  label: string;
  onApp: boolean;
  userIds: string[];
  family: Family;
  tasks: FamilyTask[];
};

export async function openTaskFamilies(teamId: string): Promise<OpenFamily[]> {
  const [team] = await db.select({ kind: teams.kind }).from(teams).where(eq(teams.id, teamId)).limit(1);
  const out: OpenFamily[] = [];
  for (const family of await listFamilies(null, teamId)) {
    const tasks = (await tasksForTokenFamily(teamId, family)).filter((t) => t.state === "open");
    if (tasks.length === 0) continue;
    out.push({
      email: family.email,
      label: familyLabel(family, teamKindOf(team?.kind)),
      onApp: family.status === "joined",
      userIds: family.userIds,
      family,
      tasks,
    });
  }
  return out;
}

export function taskNoticeFor(tasks: FamilyTask[]): TaskNotice {
  const items = tasks.slice(0, MAX_TASK_NOTICE_ITEMS).map((t) => ({ taskId: t.taskId, title: t.title, dueDate: t.dueDate, kidNames: t.kidNames }));
  return { items, more: tasks.length - items.length };
}

function dueText(dueDate: string | null) {
  return dueLabel(dueDate, todayISO())?.text ?? null;
}

// The list added under the coach's words in the email, with the family's to do
// page as its link (a signed link that needs no sign-in)
export function taskEmailExtra(origin: string, team: { id: string; code: string }, email: string, tasks: FamilyTask[]) {
  const page = `${origin}/todo/${familyTaskToken(team, email)}`;
  const line = (t: FamilyTask) => {
    const detail = [t.kidNames.length > 0 ? t.kidNames.join(", ") : null, dueText(t.dueDate)].filter(Boolean).join(", ");
    return { title: t.title, detail, href: `${page}#task-${t.taskId}` };
  };
  const items = tasks.map(line);
  const text = [
    "Still to do:",
    ...items.map((i) => `• ${i.title}${i.detail ? ` (${i.detail})` : ""}\n  ${i.href}`),
    "",
    `Open your to do list: ${page}`,
  ].join("\n");
  const html = `<p style="margin:20px 0 6px;font-weight:600">Still to do</p><ul style="margin:0;padding-left:20px">${items
    .map((i) => `<li style="margin:0 0 6px"><a href="${escapeHtml(i.href)}">${escapeHtml(i.title)}</a>${i.detail ? ` <span style="color:${emailColors.muted}">(${escapeHtml(i.detail)})</span>` : ""}</li>`)
    .join("")}</ul><p style="margin:16px 0"><a href="${escapeHtml(page)}" style="display:inline-block;background:${emailColors.primary};color:${emailColors.onPrimary};text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">Open your to do list</a></p>`;
  return { text, html };
}

// Test email to the coach, built the way a family's will be (first family picked)
export async function sendTaskReminderTest({
  teamId,
  coach,
  origin,
  subject,
  body,
  sample,
}: {
  teamId: string;
  coach: User;
  origin: string;
  subject: string;
  body: string;
  sample: OpenFamily;
}) {
  const [team] = await db.select({ name: teams.name, code: teams.code, id: teams.id }).from(teams).where(eq(teams.id, teamId)).limit(1);
  const teamName = team?.name ?? "Team";
  const coachName = coach.name?.trim() || "Your coach";
  const extra = taskEmailExtra(origin, { id: teamId, code: team?.code ?? "" }, sample.email, sample.tasks);
  return sendEmail({
    from: coachFromAddress(coach, { code: team?.code ?? "", name: teamName }).header,
    to: coach.email,
    subject: `[Test] ${subject}`,
    ...coachMessageEmail(body, coachName, teamName, extra),
  });
}

export async function remindTasks({
  teamId,
  coach,
  origin,
  subject,
  body,
  push,
  email,
  familyEmails,
}: {
  teamId: string;
  coach: User;
  origin: string;
  subject: string;
  body: string;
  push: boolean;
  email: boolean;
  familyEmails: string[];
}) {
  const [team] = await db.select({ name: teams.name, code: teams.code, id: teams.id }).from(teams).where(eq(teams.id, teamId)).limit(1);
  const teamName = team?.name ?? "Team";
  const wanted = new Set(familyEmails.map((e) => e.trim().toLowerCase()));
  // Checked against who still has something open now, not what the form showed
  const chosen = (await openTaskFamilies(teamId)).filter((f) => wanted.has(f.email));

  const counts = { messaged: 0, emailed: 0, failed: 0, pushed: 0 };
  const pushed = new Set<string>();

  const sendTo = async (family: OpenFamily) => {
    const conversation = await getOrCreateFamilyConversation(teamId, family.email, family.userIds[0] ?? null, coach.id);
    const message = await postMessage(conversation, coach, body, {
      notice: true,
      email,
      emailSubject: subject,
      taskNotice: taskNoticeFor(family.tasks),
      emailExtra: email && team ? taskEmailExtra(origin, { id: teamId, code: team.code }, family.email, family.tasks) : null,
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
          url: "/family/todo",
          tag: `tasks-${teamId}`,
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
