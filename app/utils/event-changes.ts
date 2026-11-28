// What changed about a game or practice when staff told families about it.
// Pure and unit tested (event-changes.test.ts).
//
// Staff opt in with "Notify families" when editing. Only then is the change
// saved (eventChanges, one row per notified edit, holding the values before)
// and pushed, and families' schedule cards show the old value crossed out next
// to the new one. Edits without the box (fixing a typo) do neither.

import { formatGameDate, formatGameTime, formatTimeRange } from "./dates.ts";

export type EventSnapshot = {
  date: string; // YYYY-MM-DD
  start: string | null; // HH:MM
  end: string | null; // practices only
  location: string | null;
  arriveBy: string | null; // HH:MM, resolved
};

export type ChangeField = "date" | "time" | "location" | "arriveBy";

/** Which of the details families plan around differ between two versions */
export function changedFields(before: EventSnapshot, after: EventSnapshot): ChangeField[] {
  const fields: ChangeField[] = [];
  if (before.date !== after.date) fields.push("date");
  if (before.start !== after.start || before.end !== after.end) fields.push("time");
  if ((before.location ?? "") !== (after.location ?? "")) fields.push("location");
  if (before.arriveBy !== after.arriveBy) fields.push("arriveBy");
  return fields;
}

/** What to cross out on a card: the earlier value of each field that still differs from now */
export type ChangeMarks = {
  date?: string;
  time?: { start: string | null; end: string | null };
  location?: string | null;
  arriveBy?: string | null;
};

/**
 * Compares the values from before the latest notified change with the event as
 * it is now. A field changed back since (or edited again without notifying to
 * the same value) isn't marked. Null when nothing is left to show.
 */
export function changeMarks(before: EventSnapshot, now: EventSnapshot): ChangeMarks | null {
  const marks: ChangeMarks = {};
  for (const field of changedFields(before, now)) {
    if (field === "date") marks.date = before.date;
    if (field === "time") marks.time = { start: before.start, end: before.end };
    if (field === "location") marks.location = before.location;
    if (field === "arriveBy") marks.arriveBy = before.arriveBy;
  }
  return Object.keys(marks).length > 0 ? marks : null;
}

/** Reads a stored snapshot, or null if it isn't one */
export function parseSnapshot(raw: string | null | undefined): EventSnapshot | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== "object" || typeof v.date !== "string") return null;
    const text = (x: unknown) => (typeof x === "string" ? x : null);
    return { date: v.date, start: text(v.start), end: text(v.end), location: text(v.location), arriveBy: text(v.arriveBy) };
  } catch {
    return null;
  }
}

/**
 * The push text for a notified change, naming only what changed:
 * "Sat, Dec 5: now 10:00 AM, at Field 4 (was 9:00 AM, at Field 3)."
 * "Now Sun, Dec 6, 10:00 AM (was Sat, Dec 5, 9:00 AM)."
 */
export function changeSentence(before: EventSnapshot, after: EventSnapshot, kind: "game" | "practice", { andLater = false } = {}) {
  const fields = changedFields(before, after);
  const day = (d: string) => formatGameDate(d, { weekday: "short", month: "short", day: "numeric" });
  const time = (s: EventSnapshot) => (kind === "game" ? formatGameTime(s.start) : formatTimeRange(s.start, s.end)) || "time to be set";
  const parts = (s: EventSnapshot) =>
    [
      fields.includes("date") ? day(s.date) : null,
      fields.includes("time") || (fields.includes("date") && s.start) ? time(s) : null,
      fields.includes("location") ? (s.location ? `at ${s.location}` : "place to be set") : null,
      fields.includes("arriveBy") ? (s.arriveBy ? `arrive by ${formatGameTime(s.arriveBy)}` : "no arrival time") : null,
    ]
      .filter(Boolean)
      .join(", ");
  if (fields.length === 0) return null;
  const change = `${parts(after)} (was ${parts(before)})`;
  if (fields.includes("date")) return `Now ${change}.`;
  return `${day(after.date)}${andLater ? " and later" : ""}: now ${change}.`;
}
