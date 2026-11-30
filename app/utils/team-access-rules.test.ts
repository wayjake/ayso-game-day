import { test } from "node:test";
import assert from "node:assert/strict";
import { contactGrantsAccess } from "./team-access-rules.ts";

test("adult teams: only the player's own self contact counts", () => {
  assert.equal(contactGrantsAccess("adult", "self"), true);
  for (const rel of ["parent", "guardian", "emergency", null, undefined]) assert.equal(contactGrantsAccess("adult", rel), false, String(rel));
});

test("youth teams: every contact but self counts", () => {
  assert.equal(contactGrantsAccess("youth", "self"), false);
  for (const rel of ["parent", "guardian", "emergency", null, undefined]) assert.equal(contactGrantsAccess("youth", rel), true, String(rel));
});
