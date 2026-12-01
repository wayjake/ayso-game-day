import { test } from "node:test";
import assert from "node:assert/strict";
import { eventAnchor, rsvpCtaHref, rsvpCtaLabel } from "./rsvp-cta.ts";

const game = { type: "game" as const, id: "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b" };

test("the anchor names the event type and id, so games and practices never clash", () => {
  assert.equal(eventAnchor(game), `event-game-${game.id}`);
  assert.equal(eventAnchor({ type: "practice", id: game.id }), `event-practice-${game.id}`);
});

test("a family on the app lands on their schedule at the event", () => {
  const href = rsvpCtaHref("https://app.example", game, { email: "pat@example.com", onApp: true });
  assert.equal(href, `https://app.example/family#event-game-${game.id}`);
});

test("a family not on the app goes to sign-in with their email, encoded", () => {
  const href = rsvpCtaHref("https://app.example", game, { email: "pat+team@example.com", onApp: false });
  assert.equal(href, "https://app.example/user/magic-link?email=pat%2Bteam%40example.com");
});

test("the button says what happens next", () => {
  assert.equal(rsvpCtaLabel(true), "Answer in the app");
  assert.equal(rsvpCtaLabel(false), "Sign in to answer");
});
