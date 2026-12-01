import { test } from "node:test";
import assert from "node:assert/strict";
import { coachInviteState } from "./invite-state.ts";

const now = Date.parse("2026-12-01T22:40:00Z");
const future = "2026-12-15T22:26:51.511Z";
const past = "2026-12-01T22:00:00Z";

test("a pending link before its expiry is pending", () => {
  assert.equal(coachInviteState({ status: "pending", expiresAt: future, now, hasNewer: false }), "pending");
});

test("a pending link past its expiry is expired, or replaced when a newer one exists", () => {
  assert.equal(coachInviteState({ status: "pending", expiresAt: past, now, hasNewer: false }), "expired");
  assert.equal(coachInviteState({ status: "pending", expiresAt: past, now, hasNewer: true }), "replaced");
});

test("a revoked link is cancelled, or replaced when a newer one exists", () => {
  assert.equal(coachInviteState({ status: "revoked", expiresAt: future, now, hasNewer: false }), "revoked");
  assert.equal(coachInviteState({ status: "revoked", expiresAt: future, now, hasNewer: true }), "replaced");
});

test("an accepted link stays accepted, whatever else is true", () => {
  assert.equal(coachInviteState({ status: "accepted", expiresAt: past, now, hasNewer: true }), "accepted");
});
