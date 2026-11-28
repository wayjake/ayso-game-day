import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clipEvents,
  clipTournaments,
  cutoffsByTeam,
  defaultGuestUntil,
  familyCutoff,
  guestInviteExpiry,
  guestLabel,
  guestStatus,
  noticeFits,
  parseGuestForm,
} from "./guests.ts";

test("status: the last day counts, archived from the day after", () => {
  assert.equal(guestStatus(null, "2026-11-28"), "regular");
  assert.equal(guestStatus("2026-11-30", "2026-11-28"), "guest");
  assert.equal(guestStatus("2026-11-30", "2026-11-30"), "guest");
  assert.equal(guestStatus("2026-11-30", "2026-12-01"), "archived");
});

test("a family's cutoff: any regular kid means no limit, else the latest last day", () => {
  assert.equal(familyCutoff([null]), null);
  assert.equal(familyCutoff(["2026-11-30", null]), null);
  assert.equal(familyCutoff(["2026-11-30"]), "2026-11-30");
  assert.equal(familyCutoff(["2026-11-30", "2026-12-07", "2026-12-01"]), "2026-12-07");
  assert.equal(familyCutoff([]), null);
});

test("cutoffs are worked out team by team", () => {
  const cutoffs = cutoffsByTeam([
    { teamId: "a", guestUntil: "2026-11-30" },
    { teamId: "b", guestUntil: null },
    { teamId: "a", guestUntil: "2026-11-29" },
  ]);
  assert.equal(cutoffs.get("a"), "2026-11-30");
  assert.equal(cutoffs.get("b"), null);
});

test("events after a team's cutoff are left out, other teams untouched", () => {
  const cutoffs = new Map<string, string | null>([["a", "2026-11-30"], ["b", null]]);
  const events = [
    { teamId: "a", date: "2026-11-29" },
    { teamId: "a", date: "2026-11-30" },
    { teamId: "a", date: "2026-12-01" },
    { teamId: "b", date: "2027-03-01" },
  ];
  assert.deepEqual(clipEvents(events, cutoffs).map((e) => `${e.teamId}${e.date}`), ["a2026-11-29", "a2026-11-30", "b2027-03-01"]);
});

test("a tournament straddling the cutoff is cut short; one after it is left out", () => {
  const cutoffs = new Map<string, string | null>([["a", "2026-11-30"]]);
  const out = clipTournaments(
    [
      { teamId: "a", startDate: "2026-11-29", endDate: "2026-12-01" },
      { teamId: "a", startDate: "2026-11-28", endDate: "2026-11-29" },
      { teamId: "a", startDate: "2026-12-05", endDate: "2026-12-06" },
    ],
    cutoffs
  );
  assert.deepEqual(out, [
    { teamId: "a", startDate: "2026-11-29", endDate: "2026-11-30" },
    { teamId: "a", startDate: "2026-11-28", endDate: "2026-11-29" },
  ]);
});

test("a notice goes to a guest family only when every date it names fits", () => {
  assert.equal(noticeFits(["2026-12-09"], null), true);
  assert.equal(noticeFits([], null), true);
  assert.equal(noticeFits(["2026-11-29"], "2026-11-30"), true);
  assert.equal(noticeFits(["2026-11-29", "2026-12-06"], "2026-11-30"), false);
  assert.equal(noticeFits([], "2026-11-30"), false);
});

test("the form starts on the Sunday this week ends", () => {
  assert.equal(defaultGuestUntil("2026-11-28"), "2026-11-29"); // Saturday
  assert.equal(defaultGuestUntil("2026-11-29"), "2026-11-29"); // Sunday
  assert.equal(defaultGuestUntil("2026-11-30"), "2026-12-06"); // Monday
});

test("the guest fields: off, a valid day, nothing in the past unless it was already set", () => {
  assert.deepEqual(parseGuestForm({ guest: false, lastDay: "2026-11-01" }, "2026-11-28"), { guestUntil: null });
  assert.deepEqual(parseGuestForm({ guest: true, lastDay: "2026-11-30" }, "2026-11-28"), { guestUntil: "2026-11-30" });
  assert.deepEqual(parseGuestForm({ guest: true, lastDay: "2026-11-28" }, "2026-11-28"), { guestUntil: "2026-11-28" });
  assert.ok("error" in parseGuestForm({ guest: true, lastDay: "" }, "2026-11-28"));
  assert.ok("error" in parseGuestForm({ guest: true, lastDay: "2026-11-27" }, "2026-11-28"));
  assert.deepEqual(parseGuestForm({ guest: true, lastDay: "2026-11-27" }, "2026-11-28", "2026-11-27"), { guestUntil: "2026-11-27" });
});

test("labels", () => {
  assert.equal(guestLabel(null, "2026-11-28"), null);
  assert.equal(guestLabel("2026-11-30", "2026-11-28"), "Guest until Mon, Nov 30");
  assert.equal(guestLabel("2026-11-28", "2026-11-28"), "Guest, last day today");
  assert.equal(guestLabel("2026-11-27", "2026-11-28"), "Guest, ended Nov 27");
});

test("a guest's invite link stops at the end of their last day when that's sooner", () => {
  const thirtyDays = "2026-12-28T19:00:00.000Z";
  assert.equal(guestInviteExpiry(thirtyDays, null), thirtyDays);
  assert.equal(guestInviteExpiry(thirtyDays, "2026-11-30"), "2026-12-01T08:00:00.000Z");
  assert.equal(guestInviteExpiry(thirtyDays, "2027-02-01"), thirtyDays);
});
