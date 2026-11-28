import { and, eq, inArray } from "drizzle-orm";
import { db, eventChanges } from "~/db";
import { compareIds } from "~/utils/ids";
import type { ScheduleEvent } from "~/utils/schedule";
import { changeMarks, parseSnapshot, type ChangeMarks, type EventSnapshot } from "~/utils/event-changes";

// Saving and reading notified changes. The rules are in event-changes.ts.

export function snapshotOf(event: Pick<ScheduleEvent, "date" | "time" | "endTime" | "location" | "arriveBy">): EventSnapshot {
  return { date: event.date, start: event.time, end: event.endTime, location: event.location, arriveBy: event.arriveBy };
}

export async function recordChanges(
  teamId: string,
  eventType: "game" | "practice",
  rows: { eventId: string; before: EventSnapshot }[],
  userId: string
) {
  if (rows.length === 0) return;
  await db.insert(eventChanges).values(
    rows.map((r) => ({ teamId, eventType, eventId: r.eventId, before: JSON.stringify(r.before), createdBy: userId }))
  );
}

/** For each event with a notified change still showing: what to cross out, by event key */
export async function changeMarksFor(events: ScheduleEvent[]): Promise<Record<string, ChangeMarks>> {
  const live = events.filter((e) => !e.cancelled);
  if (live.length === 0) return {};
  const teamIds = [...new Set(live.map((e) => e.teamId))];
  const ids = live.map((e) => e.id);
  const rows: { eventType: "game" | "practice"; eventId: string; id: string; before: string }[] = [];
  // Turso caps bound parameters, so look ids up in chunks
  for (let i = 0; i < ids.length; i += 200) {
    rows.push(
      ...(await db
        .select({ id: eventChanges.id, eventType: eventChanges.eventType, eventId: eventChanges.eventId, before: eventChanges.before })
        .from(eventChanges)
        .where(and(inArray(eventChanges.teamId, teamIds), inArray(eventChanges.eventId, ids.slice(i, i + 200)))))
    );
  }
  // The newest notified change per event
  const latest = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const key = `${row.eventType}-${row.eventId}`;
    const seen = latest.get(key);
    if (!seen || compareIds(row.id, seen.id) > 0) latest.set(key, row);
  }
  const out: Record<string, ChangeMarks> = {};
  for (const event of live) {
    const before = parseSnapshot(latest.get(event.key)?.before);
    const marks = before && changeMarks(before, snapshotOf(event));
    if (marks) out[event.key] = marks;
  }
  return out;
}

export async function deleteChangesForEvents(teamId: string, eventType: "game" | "practice", eventIds: string[]) {
  if (eventIds.length === 0) return;
  await db
    .delete(eventChanges)
    .where(and(eq(eventChanges.teamId, teamId), eq(eventChanges.eventType, eventType), inArray(eventChanges.eventId, eventIds)));
}
