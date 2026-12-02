import crypto from "node:crypto";
import { db, teams, teamInvites, teamMembers, users } from "~/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { escapeHtml, sendEmail } from "~/utils/email.server";
import { setStaffRole } from "~/utils/team-access.server";
import { staffRoleLabel, type StaffRole } from "~/utils/team-roles";
import { emailColors } from "~/utils/email-colors";
import { coachInviteState, type CoachInviteState } from "~/utils/invite-state";
import { logEvent, refOf } from "~/utils/log.server";

const INVITE_TTL_DAYS = 14;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function inviteUrl(request: Request, shareCode: string) {
  const origin = process.env.APP_URL?.replace(/\/$/, "") || new URL(request.url).origin;
  return `${origin}/invite/${shareCode}`;
}

function isExpired(invite: { expiresAt: string }) {
  return new Date(invite.expiresAt).getTime() < Date.now();
}

// Creates one pending invite per team. Any earlier pending invite for the same
// email and team is revoked so only the newest link works. Teams the person
// already coaches are skipped.
export async function createInvites({
  email,
  teamIds,
  invitedBy,
  role,
}: {
  email: string;
  teamIds: string[];
  invitedBy: string;
  role: StaffRole;
}) {
  const normalized = normalizeEmail(email);
  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${normalized}`)
    .limit(1);

  const created: { teamId: string; shareCode: string }[] = [];
  const skippedTeamIds: string[] = [];
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  for (const teamId of teamIds) {
    if (existingUser) {
      const [team] = await db
        .select({ coachId: teams.coachId })
        .from(teams)
        .where(eq(teams.id, teamId))
        .limit(1);
      const [membership] = await db
        .select({ id: teamMembers.id })
        .from(teamMembers)
        .where(and(
          eq(teamMembers.teamId, teamId),
          eq(teamMembers.userId, existingUser.id),
          eq(teamMembers.status, "active")
        ))
        .limit(1);

      if (team?.coachId === existingUser.id || membership) {
        skippedTeamIds.push(teamId);
        continue;
      }
    }

    await db
      .update(teamInvites)
      .set({ status: "revoked" })
      .where(and(
        eq(teamInvites.teamId, teamId),
        eq(teamInvites.email, normalized),
        eq(teamInvites.status, "pending")
      ));

    const shareCode = crypto.randomBytes(24).toString("base64url");
    await db.insert(teamInvites).values({
      teamId,
      email: normalized,
      shareCode,
      role,
      invitedBy,
      expiresAt,
    });
    created.push({ teamId, shareCode });
  }

  logEvent("invite.staff.created", {
    invited_by: invitedBy,
    role,
    email_ref: refOf(normalized),
    teams: teamIds.length,
    created: created.length,
    skipped: skippedTeamIds.length,
    existing_account: Boolean(existingUser),
  });
  return { created, skippedTeamIds };
}

export async function sendInviteEmail({
  request,
  to,
  shareCode,
  inviterName,
  inviterEmail,
  teamNames,
  role,
}: {
  request: Request;
  to: string;
  shareCode: string;
  inviterName: string;
  inviterEmail: string;
  teamNames: string[];
  role: StaffRole;
}) {
  const url = inviteUrl(request, shareCode);
  const teamList = teamNames.join(", ");
  const roleLabel = staffRoleLabel(role).toLowerCase();
  const article = /^[aeiou]/.test(roleLabel) ? "an" : "a";
  const subject = `${inviterName} invited you to join ${teamNames.length === 1 ? teamNames[0] : "their teams"} as ${article} ${roleLabel} on BenchTalk`;

  const text = [
    `${inviterName} invited you to join the team staff on BenchTalk as ${article} ${roleLabel}.`,
    ``,
    `Team${teamNames.length === 1 ? "" : "s"}: ${teamList}`,
    ``,
    `You'll be able to plan lineups, manage the roster, and edit games.`,
    ``,
    `Accept the invite: ${url}`,
    ``,
    `This link expires in ${INVITE_TTL_DAYS} days.`,
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; color: ${emailColors.ink};">
      <p>${escapeHtml(inviterName)} invited you to join the team staff on BenchTalk as ${article} ${escapeHtml(roleLabel)}.</p>
      <p><strong>Team${teamNames.length === 1 ? "" : "s"}:</strong> ${escapeHtml(teamList)}</p>
      <p>You'll be able to plan lineups, manage the roster, and edit games.</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(url)}" style="background: ${emailColors.primary}; color: ${emailColors.onPrimary}; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">Accept invite</a>
      </p>
      <p style="color: ${emailColors.muted}; font-size: 13px;">Or paste this link into your browser:<br>${escapeHtml(url)}</p>
      <p style="color: ${emailColors.muted}; font-size: 13px;">This link expires in ${INVITE_TTL_DAYS} days.</p>
    </div>
  `;

  return sendEmail({ to, subject, html, text, replyTo: inviterEmail });
}

export type InviteState = CoachInviteState;

// Looks up an invite plus every other team invited under the same email, since
// one link accepts all of them.
export async function getInviteByCode(shareCode: string) {
  const [invite] = await db
    .select()
    .from(teamInvites)
    .where(eq(teamInvites.shareCode, shareCode))
    .limit(1);

  if (!invite || !invite.email) return null;

  const pendingForEmail = await db
    .select({ id: teamInvites.id, teamId: teamInvites.teamId, teamName: teams.name, role: teamInvites.role, expiresAt: teamInvites.expiresAt })
    .from(teamInvites)
    .innerJoin(teams, eq(teamInvites.teamId, teams.id))
    .where(and(eq(teamInvites.email, invite.email), eq(teamInvites.status, "pending")));

  // A newer pending invite to the same team has taken this link's place
  const state = coachInviteState({
    status: invite.status,
    expiresAt: invite.expiresAt,
    now: Date.now(),
    hasNewer: pendingForEmail.some((row) => row.teamId === invite.teamId && row.id !== invite.id && !isExpired(row)),
  });

  const [inviter] = await db
    .select({ name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, invite.invitedBy))
    .limit(1);

  return {
    invite,
    state,
    inviterName: inviter?.name || inviter?.email || "A coach",
    teams: pendingForEmail.filter((row) => !isExpired(row)),
  };
}

// Accepts the invite behind this code and every other pending, unexpired invite
// sent to the same email address. Returns the team ids joined.
export async function acceptInvites(shareCode: string, userId: string) {
  const found = await getInviteByCode(shareCode);
  if (!found || found.state !== "pending") {
    logEvent("invite.staff.refused", { user: userId, invite_ref: refOf(shareCode), state: found ? found.state : "invalid" }, "warn");
    return [];
  }

  const teamIds = [...new Set(found.teams.map((row) => row.teamId))];

  for (const row of found.teams) {
    const [team] = await db
      .select({ coachId: teams.coachId })
      .from(teams)
      .where(eq(teams.id, row.teamId))
      .limit(1);
    if (!team || team.coachId === userId) continue;
    await setStaffRole(row.teamId, userId, row.role, found.invite.invitedBy);
  }

  await db
    .update(teamInvites)
    .set({ status: "accepted" })
    .where(inArray(teamInvites.id, found.teams.map((row) => row.id)));

  logEvent("invite.staff.accepted", { user: userId, invite_ref: refOf(shareCode), teams: teamIds.length });
  return teamIds;
}
