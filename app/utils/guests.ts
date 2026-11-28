// Guest players: a player on the team only until a last day
// (`players.guestUntil`, "YYYY-MM-DD", that day included, Pacific time). Until
// then their families get everything a regular family does, except events dated
// after the last day. From the day after, the player is archived: their
// families see nothing of the team, and the roster lists them under Past
// guests. Their Finances stay, so anything owed can still be billed and paid.
// Pure and unit tested; the database side is guests.server.ts.

import { addDays, dayOfWeek, formatGameDate, parseISODate } from "./dates.ts";

export type GuestStatus = "regular" | "guest" | "archived";

export function guestStatus(guestUntil: string | null | undefined, today: string): GuestStatus {
  if (!guestUntil) return "regular";
  return guestUntil < today ? "archived" : "guest";
}

export const isArchivedGuest = (guestUntil: string | null | undefined, today: string) =>
  guestStatus(guestUntil, today) === "archived";

/**
 * The last day a family can see events on one team, from their current kids
 * there: null (no limit) when any of them is a regular player, otherwise the
 * latest last day. Pass only kids who aren't archived.
 */
export function familyCutoff(guestUntils: (string | null | undefined)[]): string | null {
  if (guestUntils.length === 0 || guestUntils.some((g) => !g)) return null;
  return guestUntils.reduce<string>((latest, g) => (g! > latest ? g! : latest), guestUntils[0]!);
}

/** Cutoffs per team for one family: teamId → last day, or null for no limit */
export function cutoffsByTeam(kids: { teamId: string; guestUntil: string | null | undefined }[]) {
  const byTeam = new Map<string, (string | null | undefined)[]>();
  for (const k of kids) byTeam.set(k.teamId, [...(byTeam.get(k.teamId) ?? []), k.guestUntil]);
  return new Map([...byTeam].map(([teamId, list]) => [teamId, familyCutoff(list)]));
}

export const withinCutoff = (date: string, cutoff: string | null | undefined) => !cutoff || date <= cutoff;

/** Events a family may see: those on or before their cutoff for the event's team */
export function clipEvents<T extends { teamId: string; date: string }>(events: T[], cutoffs: Map<string, string | null>): T[] {
  return events.filter((e) => withinCutoff(e.date, cutoffs.get(e.teamId)));
}

/**
 * Tournaments a family may see. One starting after the cutoff is left out; one
 * running past it is cut short at the cutoff, so a calendar shows only the days
 * they're with the team (its later games are left out by clipEvents).
 */
export function clipTournaments<T extends { teamId: string; startDate: string; endDate: string }>(
  tournaments: T[],
  cutoffs: Map<string, string | null>
): T[] {
  const out: T[] = [];
  for (const t of tournaments) {
    const cutoff = cutoffs.get(t.teamId);
    if (!cutoff) out.push(t);
    else if (t.startDate <= cutoff) out.push(t.endDate > cutoff ? { ...t, endDate: cutoff } : t);
  }
  return out;
}

/**
 * Whether a notice that names these dates may go to a family with this cutoff:
 * only when every date is on or before it. A notice naming no dates (a whole
 * series with no end) goes only to families with no cutoff.
 */
export function noticeFits(dates: string[], cutoff: string | null | undefined) {
  if (!cutoff) return true;
  return dates.length > 0 && dates.every((d) => d <= cutoff);
}

/** The Sunday this week ends on (today when it's Sunday): the form's starting last day */
export function defaultGuestUntil(today: string) {
  const dow = dayOfWeek(today);
  return dow === 0 ? today : addDays(today, 7 - dow);
}

/**
 * The guest fields of the player form. A guest's last day can be in the past
 * only when it was already set to that (editing an archived guest without
 * bringing them back); otherwise it's today or later.
 */
export function parseGuestForm(
  form: { guest: boolean; lastDay: string },
  today: string,
  current: string | null = null
): { guestUntil: string | null } | { error: string } {
  if (!form.guest) return { guestUntil: null };
  const lastDay = form.lastDay.trim();
  if (!parseISODate(lastDay)) return { error: "Pick the guest player's last day." };
  if (lastDay < today && lastDay !== current) return { error: "The last day can't be in the past." };
  return { guestUntil: lastDay };
}

/** "Sun, Nov 30" */
export const shortDay = (iso: string) => formatGameDate(iso, { weekday: "short", month: "short", day: "numeric" });

/** "Guest until Sun, Nov 30", "Guest, last day today", "Guest, ended Nov 30", or null for a regular player */
export function guestLabel(guestUntil: string | null | undefined, today: string): string | null {
  const status = guestStatus(guestUntil, today);
  if (status === "regular") return null;
  if (status === "archived") return `Guest, ended ${formatGameDate(guestUntil!, { month: "short", day: "numeric" })}`;
  return guestUntil === today ? "Guest, last day today" : `Guest until ${shortDay(guestUntil!)}`;
}

/**
 * When a guest family's invite link stops working: the usual lifetime, or the
 * end of the guest's last day (Pacific, taken as 8:00 UTC the day after) when
 * that comes first. Returns an ISO timestamp.
 */
export function guestInviteExpiry(defaultExpiresAt: string, guestUntil: string | null | undefined) {
  if (!guestUntil) return defaultExpiresAt;
  const end = `${addDays(guestUntil, 1)}T08:00:00.000Z`;
  return end < defaultExpiresAt ? end : defaultExpiresAt;
}
