import { test } from "node:test";
import assert from "node:assert/strict";
import { groupHouseholds, householdOnApp, householdStatus, householdsOnApp } from "./households.ts";

type Status = "joined" | "invited" | "expired" | "not-invited";
const fam = (email: string, status: Status, kids: [string, boolean][]) => ({
  email,
  status,
  kids: kids.map(([id, reached]) => ({ id, reached })),
});

test("two parents of the same kids are one household", () => {
  const households = groupHouseholds([
    fam("rosie@x", "joined", [["ben", true], ["jacob", true]]),
    fam("tim@x", "invited", [["jacob", true], ["ben", true]]),
    fam("carrie@x", "joined", [["flip", true]]),
  ]);
  assert.deepEqual(households.map((h) => h.map((f) => f.email)), [["rosie@x", "tim@x"], ["carrie@x"]]);
});

test("one parent on the app puts the household on it", () => {
  const { households, onApp, notOnApp } = householdsOnApp([
    fam("rosie@x", "joined", [["ben", true], ["jacob", true]]),
    fam("tim@x", "invited", [["ben", true], ["jacob", true]]),
    fam("gregory@x", "joined", [["jordan", true]]),
    fam("allison@x", "not-invited", [["jordan", true]]),
    fam("new@x", "invited", [["sam", false]]),
  ]);
  assert.equal(households.length, 3);
  assert.equal(onApp.length, 2);
  assert.deepEqual(notOnApp.map((h) => h[0].email), ["new@x"]);
});

test("a parent whose kids all have another parent on the app counts as on it", () => {
  // Mom is on for both kids; Dad is listed only for Ben, so he's a household of his own
  const dad = [fam("dad@x", "not-invited", [["ben", true]])];
  assert.equal(householdOnApp(dad), true);
  // ...but not when one of his kids has nobody on the app
  assert.equal(householdOnApp([fam("dad@x", "not-invited", [["ben", true], ["max", false]])]), false);
});

test("a joined parent counts even before every kid is linked", () => {
  assert.equal(householdOnApp([fam("a@x", "joined", [["ben", true], ["new", false]])]), true);
});

test("nobody on the app, no kids reached", () => {
  assert.equal(householdOnApp([fam("a@x", "invited", [["ben", false]]), fam("b@x", "expired", [["ben", false]])]), false);
});

test("a household's status is the furthest any parent got", () => {
  assert.equal(householdStatus([fam("a@x", "not-invited", []), fam("b@x", "invited", [])]), "invited");
  assert.equal(householdStatus([fam("a@x", "expired", []), fam("b@x", "not-invited", [])]), "expired");
  assert.equal(householdStatus([fam("a@x", "not-invited", [])]), "not-invited");
});
