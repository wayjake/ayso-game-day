import { db, contacts, guardians, players } from "~/db";
import { and, eq, gte, inArray, isNull, or } from "drizzle-orm";
import { todayISO } from "~/utils/dates";
import { cutoffsByTeam, familyCutoff, noticeFits } from "~/utils/guests";
import { grantsAccess } from "~/utils/access-filters.server";

// The database side of guest players (rules in guests.ts). A player is current
// unless they're a guest whose last day has passed. Anything that decides who
// is on a team (family access, pushes, rosters, pickers) goes through these, so
// an archived guest's family drops out everywhere at once. Finances doesn't:
// what they owe can still be billed and paid.

/** Players on the team on this day: regular players, and guests up to their last day */
export const onTeamOn = (date: string) => or(isNull(players.guestUntil), gte(players.guestUntil, date))!;

/** Players who aren't archived guests (use in a query that has `players`) */
export const currentPlayer = (today = todayISO()) => onTeamOn(today);

const currentPlayerIds = (today: string) => db.select({ id: players.id }).from(players).where(currentPlayer(today));

/**
 * Guardian rows that let someone in today (use in a query on `guardians`): the
 * player isn't an archived guest, and the row counts for the team's kind
 * (grantsAccess: on an adult team only the player's own account does).
 */
export const currentGuardian = (today = todayISO()) => and(inArray(guardians.playerId, currentPlayerIds(today)), grantsAccess())!;

/** Contacts of players who aren't archived guests, plus contacts with no player */
export const currentContact = (today = todayISO()) =>
  or(isNull(contacts.playerId), inArray(contacts.playerId, currentPlayerIds(today)))!;

/**
 * Each current family's cutoff on a team: parent user id → the last day they
 * may see events (null = no limit). Families with no current kids aren't in it.
 */
export async function teamFamilyCutoffs(teamId: string, today = todayISO()) {
  const rows = await db
    .select({ userId: guardians.userId, guestUntil: players.guestUntil })
    .from(guardians)
    .innerJoin(players, eq(guardians.playerId, players.id))
    .where(and(eq(guardians.teamId, teamId), currentPlayer(today), grantsAccess()));
  const byUser = new Map<string, (string | null)[]>();
  for (const r of rows) byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r.guestUntil]);
  return new Map([...byUser].map(([userId, list]) => [userId, familyCutoff(list)]));
}

/** Of these parents, the ones a notice naming these dates may reach (see noticeFits) */
export async function parentsForDates(teamId: string, userIds: string[], dates: string[]) {
  if (userIds.length === 0) return [];
  const cutoffs = await teamFamilyCutoffs(teamId);
  return userIds.filter((id) => cutoffs.has(id) && noticeFits(dates, cutoffs.get(id)));
}

/** One family's cutoffs per team, from their kids (getKids already leaves out archived ones) */
export const familyCutoffs = cutoffsByTeam;
