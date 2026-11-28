import { test } from "node:test";
import assert from "node:assert/strict";
import { arrivalCalendarEvent, arriveLabel, arriveTime, eventArriveOptions, readEventArrive, readTeamArrive, resolveArrive } from "./arrival.ts";

test("an event follows the team default only while its own value is null", () => {
  assert.equal(resolveArrive(null, 30), 30);
  assert.equal(resolveArrive(null, 45), 45); // default changed: it moves
  assert.equal(resolveArrive(null, null), null); // default cleared: nothing
  assert.equal(resolveArrive(15, 30), 15); // its own value wins
  assert.equal(resolveArrive(15, null), 15);
  assert.equal(resolveArrive(0, 30), null); // explicitly none
  assert.equal(resolveArrive(undefined, undefined), null);
});

test("arrive time counts back from the start", () => {
  assert.equal(arriveTime("09:00", 30), "08:30");
  assert.equal(arriveTime("18:00", 90), "16:30");
  assert.equal(arriveTime("00:15", 30), "23:45");
  assert.equal(arriveTime(null, 30), null);
  assert.equal(arriveTime("09:00", null), null);
  assert.equal(arriveTime("9am", 30), null);
});

test("labels", () => {
  assert.equal(arriveLabel(30), "30 min early");
  assert.equal(arriveLabel(60), "1 hr early");
  assert.equal(arriveLabel(90), "1 hr 30 min early");
});

test("reading the team default", () => {
  assert.equal(readTeamArrive(""), null);
  assert.equal(readTeamArrive("0"), null);
  assert.equal(readTeamArrive("45"), 45);
  assert.equal(readTeamArrive("-5"), undefined);
  assert.equal(readTeamArrive("500"), undefined);
  assert.equal(readTeamArrive(null), null);
});

test("reading an event's own choice keeps default and none apart", () => {
  assert.equal(readEventArrive(""), null);
  assert.equal(readEventArrive("0"), 0);
  assert.equal(readEventArrive("15"), 15);
  assert.equal(readEventArrive("abc"), undefined);
  assert.equal(readEventArrive(null), null);
});

test("event options name the default and keep an unusual stored value", () => {
  const options = eventArriveOptions(30, null);
  assert.equal(options[0].value, "");
  assert.equal(options[0].label, "Team default (30 min early)");
  assert.equal(options[1].value, "0");
  assert.equal(eventArriveOptions(null, null)[0].label, "Team default (no arrival time)");
  assert.ok(eventArriveOptions(null, 25).some((o) => o.value === "25"));
});

test("the calendar's arrival event runs from arriving to the start, busy, with its own uid", () => {
  const base = { type: "game" as const, id: "g1", date: "2026-12-05", time: "09:00", arriveMinutes: 45, location: "Field 3", cancelled: false };
  const ev = arrivalCalendarEvent(base, { what: "Game vs Lightning", url: "https://x/y" })!;
  assert.equal(ev.uid, "game-g1-arrive@benchtalk.app");
  assert.equal(ev.summary, "Arrive: Game vs Lightning");
  assert.equal(ev.start, "08:15");
  assert.equal(ev.end, "09:00");
  assert.equal(ev.busy, true);
  assert.equal(ev.cancelled, false);
  assert.match(ev.description!, /Arrive by 8:15 AM, 45 min before\. Kickoff at 9:00 AM\./);
});

test("no arrival event without a time or an arrival time; cancelled carries over", () => {
  const base = { type: "practice" as const, id: "p1", date: "2026-12-05", time: "18:00", arriveMinutes: 10, location: null, cancelled: false };
  assert.equal(arrivalCalendarEvent({ ...base, time: null }, { what: "Practice", url: "u" }), null);
  assert.equal(arrivalCalendarEvent({ ...base, arriveMinutes: null }, { what: "Practice", url: "u" }), null);
  assert.equal(arrivalCalendarEvent({ ...base, time: "00:05" }, { what: "Practice", url: "u" }), null);
  const cancelled = arrivalCalendarEvent({ ...base, cancelled: true }, { what: "Practice", url: "u" })!;
  assert.equal(cancelled.cancelled, true);
  assert.equal(cancelled.summary, "Cancelled: Arrive: Practice");
  assert.match(cancelled.description!, /Practice starts at 6:00 PM/);
});
