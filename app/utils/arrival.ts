// Arrive-by times for games and practices. Pure and unit tested (arrival.test.ts).
//
// Each team has a default per event type (teams.gameArriveMinutes,
// teams.practiceArriveMinutes; null = no arrival time). Each event stores its
// own choice in arriveMinutes:
//   null -> follow the team's default, so changing the default moves it
//   0    -> no arrival time, whatever the default says
//   N    -> N minutes before the start, whatever the default says
// Forms must prefill from the stored value, never the resolved one, or saving
// an unrelated change would pin an event that was following the default.

import type { IcalEvent } from "./ical.ts";
import { formatGameTime } from "./dates.ts";

export const ARRIVE_CHOICES = [5, 10, 15, 20, 30, 45, 60, 90] as const;
export const ARRIVE_MAX = 180;

/** Minutes to arrive early for an event, or null when there's no arrival time */
export function resolveArrive(own: number | null | undefined, teamDefault: number | null | undefined): number | null {
  const minutes = own ?? teamDefault ?? null;
  return minutes && minutes > 0 ? minutes : null;
}

/** "HH:MM" to arrive by, or null without a start time or arrival time */
export function arriveTime(start: string | null | undefined, minutes: number | null): string | null {
  if (!start || !minutes || !/^\d{2}:\d{2}$/.test(start)) return null;
  const [h, m] = start.split(":").map(Number);
  const total = (((h * 60 + m - minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** "30 min early", "1 hr early", "1 hr 30 min early" */
export function arriveLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const parts = [h ? `${h} hr` : null, m ? `${m} min` : null].filter(Boolean);
  return `${parts.join(" ")} early`;
}

/**
 * A team default from its form field: "" = no arrival time, else minutes.
 * Returns undefined for anything else.
 */
export function readTeamArrive(raw: unknown): number | null | undefined {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value === "" || value === "0") return null;
  return readMinutes(value);
}

/**
 * An event's own choice from its form field: "" = the team's default (null),
 * "0" = none, else minutes. Returns undefined for anything else.
 */
export function readEventArrive(raw: unknown): number | null | undefined {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value === "") return null;
  if (value === "0") return 0;
  return readMinutes(value);
}

function readMinutes(value: string) {
  if (!/^\d{1,3}$/.test(value)) return undefined;
  const n = Number(value);
  return n >= 1 && n <= ARRIVE_MAX ? n : undefined;
}

/** The select options for an event's form: the default first, then none, then each choice */
export function eventArriveOptions(teamDefault: number | null, current: number | null) {
  const minutes = new Set<number>(ARRIVE_CHOICES);
  // Keep an unusual stored value selectable rather than silently changing it
  if (current && current > 0) minutes.add(current);
  return [
    { value: "", label: teamDefault ? `Team default (${arriveLabel(teamDefault)})` : "Team default (no arrival time)" },
    { value: "0", label: "No arrival time" },
    ...[...minutes].sort((a, b) => a - b).map((n) => ({ value: String(n), label: arriveLabel(n) })),
  ];
}

/**
 * The calendar's second event for an arrival time: from arriving to the start,
 * busy, with its own UID so the event itself never changes. Null when there's
 * nothing to show (no start time or no arrival time).
 */
export function arrivalCalendarEvent(
  event: { type: "game" | "practice"; id: string; date: string; time: string | null; arriveMinutes: number | null; location: string | null; cancelled: boolean },
  { what, url }: { what: string; url: string } // what: "Game vs Galaxy", with any team prefix
): IcalEvent | null {
  const start = arriveTime(event.time, event.arriveMinutes);
  if (!start || !event.time || !event.arriveMinutes) return null;
  // An early start that crosses midnight would end before it begins: skip it
  if (start > event.time) return null;
  const begins = event.type === "game" ? "Kickoff" : "Practice starts";
  return {
    uid: `${event.type}-${event.id}-arrive@benchtalk.app`,
    summary: `${event.cancelled ? "Cancelled: " : ""}Arrive: ${what}`,
    date: event.date,
    start,
    end: event.time,
    busy: true,
    location: event.location,
    description: [
      event.cancelled ? "This was cancelled." : null,
      `Arrive by ${formatGameTime(start)}, ${arriveLabel(event.arriveMinutes).replace(" early", "")} before. ${begins} at ${formatGameTime(event.time)}.`,
      `RSVP and details: ${url}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
    url,
    cancelled: event.cancelled,
  };
}

/** " Arrive by 8:30 AM." for the end of a notification, or "" */
export function arrivePhrase(start: string | null | undefined, minutes: number | null) {
  const at = arriveTime(start, minutes);
  return at ? ` Arrive by ${formatGameTime(at)}.` : "";
}
