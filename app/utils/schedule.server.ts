import { currentPlayer, parentsForDates } from "~/utils/guests.server";
import { db, games, practices, rsvps, players, teams, tournaments } from "~/db";
import { and, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { RsvpStatus, ScheduleEvent } from "~/utils/schedule";
import type { EventNotice, EventNoticeKind } from "~/utils/event-notice";
import type { EventSnapshot } from "~/utils/event-changes";
import { arriveTime, resolveArrive } from "~/utils/arrival";
import { getParentUserIds } from "~/utils/family.server";
import { sendPush } from "~/utils/push.server";
import { getOrCreateTeamConversation, postMessage } from "~/utils/messages.server";

// Games and practices as one list, plus RSVPs. Types and pure helpers that
// components need live in schedule.ts.

export async function getEvents(
  teamIds: string[],
  { from, to }: { from?: string; to?: string } = {}
): Promise<ScheduleEvent[]> {
  if (teamIds.length === 0) return [];

  const gameRows = await db
    .select()
    .from(games)
    .where(and(
      inArray(games.teamId, teamIds),
      from ? gte(games.gameDate, from) : undefined,
      to ? lte(games.gameDate, to) : undefined
    ));

  const practiceRows = await db
    .select()
    .from(practices)
    .where(and(
      inArray(practices.teamId, teamIds),
      from ? gte(practices.practiceDate, from) : undefined,
      to ? lte(practices.practiceDate, to) : undefined
    ));

  const names = await tournamentNames(gameRows);
  const defaults = await arriveDefaults(teamIds);
  const events = [...gameRows.map((g) => gameToEvent(g, names, defaults)), ...practiceRows.map((p) => practiceToEvent(p, defaults))];

  return events.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99"));
}

async function tournamentNames(rows: { tournamentId: string | null }[]) {
  const ids = [...new Set(rows.map((r) => r.tournamentId).filter((id): id is string => !!id))];
  if (ids.length === 0) return new Map<string, string>();
  const found = await db.select({ id: tournaments.id, name: tournaments.name }).from(tournaments).where(inArray(tournaments.id, ids));
  return new Map(found.map((t) => [t.id, t.name]));
}

type ArriveDefaults = Map<string, { game: number | null; practice: number | null }>;

async function arriveDefaults(teamIds: string[]): Promise<ArriveDefaults> {
  const ids = [...new Set(teamIds)];
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: teams.id, game: teams.gameArriveMinutes, practice: teams.practiceArriveMinutes })
    .from(teams)
    .where(inArray(teams.id, ids));
  return new Map(rows.map((r) => [r.id, { game: r.game, practice: r.practice }]));
}

function gameToEvent(g: typeof games.$inferSelect, names: Map<string, string>, defaults: ArriveDefaults): ScheduleEvent {
  const arriveMinutes = resolveArrive(g.arriveMinutes, defaults.get(g.teamId)?.game);
  return {
    key: `game-${g.id}`,
    type: "game",
    id: g.id,
    teamId: g.teamId,
    date: g.gameDate,
    time: g.gameTime,
    endTime: null,
    title: g.opponent ? `vs ${g.opponent}` : "Game",
    location: g.field,
    homeAway: g.homeAway,
    notes: g.familyNotes, // games.notes is the coach's own and never leaves the staff pages
    arriveMinutes,
    arriveBy: arriveTime(g.gameTime, arriveMinutes),
    cancelled: g.status === "cancelled",
    seriesId: null,
    tournament: g.tournamentId && names.has(g.tournamentId) ? { id: g.tournamentId, name: names.get(g.tournamentId)! } : null,
  };
}

function practiceToEvent(p: typeof practices.$inferSelect, defaults: ArriveDefaults): ScheduleEvent {
  const arriveMinutes = resolveArrive(p.arriveMinutes, defaults.get(p.teamId)?.practice);
  return {
    key: `practice-${p.id}`,
    type: "practice",
    id: p.id,
    teamId: p.teamId,
    date: p.practiceDate,
    time: p.startTime,
    endTime: p.endTime,
    title: "Practice",
    location: p.location,
    homeAway: null,
    notes: p.notes,
    arriveMinutes,
    arriveBy: arriveTime(p.startTime, arriveMinutes),
    cancelled: p.status === "cancelled",
    seriesId: p.seriesId,
    tournament: null,
  };
}

// The event, if it belongs to the team
export async function getTeamEvent(teamId: string, type: string, id: string | null): Promise<ScheduleEvent | null> {
  if (!id) return null;
  if (type === "game") {
    const [g] = await db.select().from(games).where(and(eq(games.id, id), eq(games.teamId, teamId))).limit(1);
    return g ? gameToEvent(g, await tournamentNames([g]), await arriveDefaults([teamId])) : null;
  }
  if (type === "practice") {
    const [p] = await db.select().from(practices).where(and(eq(practices.id, id), eq(practices.teamId, teamId))).limit(1);
    return p ? practiceToEvent(p, await arriveDefaults([teamId])) : null;
  }
  return null;
}

export type RsvpRow = {
  playerId: string;
  eventType: "game" | "practice";
  eventId: string;
  status: RsvpStatus;
  note: string | null;
  respondedBy: string; // user id of whoever answered (a parent, or staff answering for the family)
};

export async function getRsvps(teamIds: string[], playerIds?: string[]): Promise<RsvpRow[]> {
  if (teamIds.length === 0) return [];
  return db
    .select({
      playerId: rsvps.playerId,
      eventType: rsvps.eventType,
      eventId: rsvps.eventId,
      status: rsvps.status,
      note: rsvps.note,
      respondedBy: rsvps.respondedBy,
    })
    .from(rsvps)
    .where(and(inArray(rsvps.teamId, teamIds), playerIds ? inArray(rsvps.playerId, playerIds) : undefined));
}

export async function getEventRsvps(eventType: "game" | "practice", eventId: string) {
  return db
    .select({
      playerId: rsvps.playerId,
      status: rsvps.status,
      note: rsvps.note,
      respondedBy: rsvps.respondedBy,
      updatedAt: rsvps.updatedAt,
    })
    .from(rsvps)
    .where(and(eq(rsvps.eventType, eventType), eq(rsvps.eventId, eventId)));
}

// Upsert one player's answer. Callers check that the responder may answer for
// this player and that the event belongs to the player's team. Returns the
// previous status so callers can tell a change from a repeat.
export async function setRsvp({
  teamId,
  playerId,
  eventType,
  eventId,
  status,
  note,
  respondedBy,
}: {
  teamId: string;
  playerId: string;
  eventType: "game" | "practice";
  eventId: string;
  status: RsvpStatus | null; // null clears the answer
  note?: string | null;
  respondedBy: string;
}) {
  const [previous] = await db
    .select({ status: rsvps.status })
    .from(rsvps)
    .where(and(eq(rsvps.eventType, eventType), eq(rsvps.eventId, eventId), eq(rsvps.playerId, playerId)))
    .limit(1);

  if (status === null) {
    await db
      .delete(rsvps)
      .where(and(eq(rsvps.eventType, eventType), eq(rsvps.eventId, eventId), eq(rsvps.playerId, playerId)));
    return previous?.status ?? null;
  }

  await db
    .insert(rsvps)
    .values({ teamId, playerId, eventType, eventId, status, note: note ?? null, respondedBy })
    .onConflictDoUpdate({
      target: [rsvps.eventType, rsvps.eventId, rsvps.playerId],
      set: { status, note: note ?? null, respondedBy, updatedAt: sql`CURRENT_TIMESTAMP` },
    });
  return previous?.status ?? null;
}

// The team's players, or with `on`, the ones on the team that day: a guest
// player only up to their last day (so a past event still lists them)
export async function getTeamPlayers(teamId: string, { on }: { on?: string } = {}) {
  return db
    .select({ id: players.id, name: players.name, jerseyNumber: players.jerseyNumber, profilePicture: players.profilePicture })
    .from(players)
    .where(and(eq(players.teamId, teamId), on ? or(isNull(players.guestUntil), gte(players.guestUntil, on)) : currentPlayer()))
    .orderBy(players.name);
}

// Push to every linked family on the team, e.g. when the schedule changes.
// `dates` are the event days the notice names: a guest family hears only when
// all of them fall on or before their guest's last day (none: regular families only).
export async function notifyFamilies(teamId: string, payload: { title: string; body: string; tag?: string }, dates: string[]) {
  const parents = await parentsForDates(teamId, await getParentUserIds(teamId), dates);
  await sendPush(parents, "team", { ...payload, url: "/family" });
}

// A schedule notice staff chose to send (a change, a cancel, a restore) also
// goes in the team chat from them, so it's on record where everyone talks:
// the message alone (the push title isn't repeated), with a card for the event
// when there is one. No chat push (notifyFamilies already sent one), and it
// doesn't mark the chat read for them.
export async function postScheduleNotice(
  teamId: string,
  sender: { id: string; name: string | null; email: string },
  body: string,
  eventNotice: EventNotice | null
) {
  const conversation = await getOrCreateTeamConversation(teamId);
  await postMessage(conversation, sender, body, { notice: true, eventNotice });
}

/** The event card for a notice: what families see about it, as it is now */
export function noticeFor(
  kind: EventNoticeKind,
  event: ScheduleEvent | null | undefined,
  { before = null, laterInSeries = 0 }: { before?: EventSnapshot | null; laterInSeries?: number } = {}
): EventNotice | null {
  if (!event) return null;
  return {
    kind,
    eventType: event.type,
    eventId: event.id,
    title: event.type === "game" ? event.title : null,
    homeAway: event.type === "game" ? event.homeAway : null,
    before: kind === "changed" ? before : null,
    after: { date: event.date, start: event.time, end: event.endTime, location: event.location, arriveBy: event.arriveBy },
    laterInSeries,
  };
}
