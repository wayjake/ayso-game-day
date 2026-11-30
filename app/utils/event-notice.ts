// A schedule notice posted in the team chat (a notified change, a cancel, a
// restore) carries the event as it was then, so the chat shows a card for it:
// the old details crossed out next to the new ones, or the whole event
// crossed out when it's cancelled. A snapshot, not a lookup, so an old notice
// doesn't change when the event is edited again or deleted.
// Pure and unit tested (event-notice.test.ts).
//
// Only what families already see goes in it: never the coach's game notes.

import { parseSnapshot, type EventSnapshot } from "./event-changes.ts";

export type EventNoticeKind = "changed" | "cancelled" | "restored";

export type EventNotice = {
  kind: EventNoticeKind;
  eventType: "game" | "practice";
  eventId: string;
  /** Games: "vs Eagles". Practices: null (the card names the day) */
  title: string | null;
  homeAway: "home" | "away" | null;
  /** Changes only: the event before the edit */
  before: EventSnapshot | null;
  /** The event as of the notice */
  after: EventSnapshot;
  /** A series edit: how many later practices changed with it */
  laterInSeries: number;
};

const KINDS: EventNoticeKind[] = ["changed", "cancelled", "restored"];

export function serializeEventNotice(notice: EventNotice) {
  return JSON.stringify(notice);
}

/** Reads a stored notice, or null if it isn't one (old messages have none) */
export function parseEventNotice(raw: string | null | undefined): EventNotice | null {
  if (!raw) return null;
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object") return null;
  if (!KINDS.includes(v.kind as EventNoticeKind)) return null;
  if (v.eventType !== "game" && v.eventType !== "practice") return null;
  if (typeof v.eventId !== "string") return null;
  const after = parseSnapshot(JSON.stringify(v.after ?? null));
  if (!after) return null;
  return {
    kind: v.kind as EventNoticeKind,
    eventType: v.eventType,
    eventId: v.eventId,
    title: typeof v.title === "string" ? v.title : null,
    homeAway: v.homeAway === "home" || v.homeAway === "away" ? v.homeAway : null,
    before: v.kind === "changed" ? parseSnapshot(JSON.stringify(v.before ?? null)) : null,
    after,
    laterInSeries: typeof v.laterInSeries === "number" && v.laterInSeries > 0 ? Math.floor(v.laterInSeries) : 0,
  };
}
