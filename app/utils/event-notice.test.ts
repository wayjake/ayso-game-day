import { test } from "node:test";
import assert from "node:assert/strict";
import { parseEventNotice, serializeEventNotice, type EventNotice } from "./event-notice.ts";

const after = { date: "2026-12-05", start: "10:00", end: null, location: "Field 4", arriveBy: "09:30" };
const before = { ...after, start: "09:00", location: "Field 3" };

const change: EventNotice = {
  kind: "changed",
  eventType: "game",
  eventId: "0198e234-cd40-72f3-a612-a0b494f1d8dc",
  title: "vs Eagles",
  homeAway: "home",
  before,
  after,
  laterInSeries: 0,
};

test("a notice survives a round trip", () => {
  assert.deepEqual(parseEventNotice(serializeEventNotice(change)), change);
});

test("nothing stored, bad JSON or the wrong shape reads as no notice", () => {
  assert.equal(parseEventNotice(null), null);
  assert.equal(parseEventNotice(""), null);
  assert.equal(parseEventNotice("{not json"), null);
  assert.equal(parseEventNotice("[]"), null);
  assert.equal(parseEventNotice(JSON.stringify({ ...change, kind: "deleted" })), null);
  assert.equal(parseEventNotice(JSON.stringify({ ...change, eventType: "tournament" })), null);
  assert.equal(parseEventNotice(JSON.stringify({ ...change, eventId: 7 })), null);
  assert.equal(parseEventNotice(JSON.stringify({ ...change, after: null })), null);
  assert.equal(parseEventNotice(JSON.stringify({ ...change, after: { start: "10:00" } })), null);
});

test("only a change keeps the before snapshot", () => {
  const cancelled = parseEventNotice(JSON.stringify({ ...change, kind: "cancelled" }));
  assert.equal(cancelled?.before, null);
  assert.deepEqual(cancelled?.after, after);
});

test("odd optional fields fall back to safe values", () => {
  const n = parseEventNotice(JSON.stringify({ ...change, title: 3, homeAway: "neutral", laterInSeries: -2 }));
  assert.equal(n?.title, null);
  assert.equal(n?.homeAway, null);
  assert.equal(n?.laterInSeries, 0);
  assert.equal(parseEventNotice(JSON.stringify({ ...change, laterInSeries: 4.7 }))?.laterInSeries, 4);
});
