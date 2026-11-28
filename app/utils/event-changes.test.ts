import { test } from "node:test";
import assert from "node:assert/strict";
import { changeMarks, changeSentence, changedFields, parseSnapshot, type EventSnapshot } from "./event-changes.ts";

const base: EventSnapshot = { date: "2026-12-05", start: "09:00", end: null, location: "Field 3", arriveBy: "08:15" };

test("changed fields are the ones families plan around", () => {
  assert.deepEqual(changedFields(base, base), []);
  assert.deepEqual(changedFields(base, { ...base, date: "2026-12-06" }), ["date"]);
  assert.deepEqual(changedFields(base, { ...base, start: "10:00", arriveBy: "09:15" }), ["time", "arriveBy"]);
  assert.deepEqual(changedFields(base, { ...base, end: "10:00" }), ["time"]);
  assert.deepEqual(changedFields(base, { ...base, location: "Field 4" }), ["location"]);
  // Blank and missing locations are the same
  assert.deepEqual(changedFields({ ...base, location: null }, { ...base, location: "" }), []);
});

test("marks hold the earlier value of each field still different now", () => {
  const now = { ...base, start: "10:00", arriveBy: "09:15", location: "Field 4" };
  assert.deepEqual(changeMarks(base, now), { time: { start: "09:00", end: null }, location: "Field 3", arriveBy: "08:15" });
  assert.deepEqual(changeMarks(base, { ...base, date: "2026-12-06" }), { date: "2026-12-05" });
});

test("a field changed back isn't marked, and nothing left means null", () => {
  assert.equal(changeMarks(base, base), null);
  // Arrival newly added: nothing to cross out, but it's still marked as new
  assert.deepEqual(changeMarks({ ...base, arriveBy: null }, base), { arriveBy: null });
});

test("snapshots read back safely", () => {
  assert.deepEqual(parseSnapshot(JSON.stringify(base)), base);
  assert.equal(parseSnapshot("not json"), null);
  assert.equal(parseSnapshot(JSON.stringify({ start: "09:00" })), null);
  assert.equal(parseSnapshot(null), null);
});

test("the push names only what changed, old and new", () => {
  assert.equal(
    changeSentence(base, { ...base, start: "10:00", location: "Field 4" }, "game"),
    "Sat, Dec 5: now 10:00 AM, at Field 4 (was 9:00 AM, at Field 3)."
  );
  assert.equal(changeSentence(base, { ...base, date: "2026-12-06" }, "game"), "Now Sun, Dec 6, 9:00 AM (was Sat, Dec 5, 9:00 AM).");
  assert.equal(
    changeSentence(base, { ...base, arriveBy: null }, "game"),
    "Sat, Dec 5: now no arrival time (was arrive by 8:15 AM)."
  );
  const practice = { date: "2026-12-02", start: "18:00", end: "19:00", location: "Hart Park", arriveBy: null };
  assert.equal(
    changeSentence(practice, { ...practice, start: "17:30", end: "19:00" }, "practice"),
    "Wed, Dec 2: now 5:30 – 7:00 PM (was 6:00 – 7:00 PM)."
  );
  assert.equal(
    changeSentence(practice, { ...practice, location: "Field 2" }, "practice", { andLater: true }),
    "Wed, Dec 2 and later: now at Field 2 (was at Hart Park)."
  );
  assert.equal(changeSentence(base, base, "game"), null);
});
