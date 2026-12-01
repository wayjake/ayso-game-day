import { test } from "node:test";
import assert from "node:assert/strict";
import { TEAM_KINDS, TEAM_KIND_CHOICES, ageGroupLabel, andNames, parseTeamKind, possessive, teamKindOf, teamWords } from "./team-words.ts";
import { playerLabel as _pl } from "./team-words.ts";

test("youth teams talk about families and kids", () => {
  const w = teamWords("youth");
  assert.equal(w.family, "family");
  assert.equal(w.Families, "Families");
  assert.equal(w.yourKids, "your kids");
  assert.equal(w.kids, "kids");
  assert.equal(w.parents, "parents");
});

test("adult teams talk about players and you", () => {
  const w = teamWords("adult");
  assert.equal(w.family, "player");
  assert.equal(w.families, "players");
  assert.equal(w.Families, "Players");
  assert.equal(w.YourKids, "You");
  assert.equal(w.kids, "players");
  assert.equal(w.parent, "player");
  assert.equal(w.parentEmail, "email");
});

test("a missing or unknown kind reads as youth", () => {
  assert.equal(teamWords(null).kind, "youth");
  assert.equal(teamWords(undefined).kind, "youth");
  assert.equal(teamKindOf("adult"), "adult");
  assert.equal(teamKindOf("senior"), "youth");
  assert.equal(teamKindOf(null), "youth");
});

test("a youth household is named after its kids' first names", () => {
  const { householdName } = teamWords("youth");
  assert.equal(householdName(["Dev Patel"]), "Dev's family");
  assert.equal(householdName(["Mia Chen", "Leo Chen"]), "Mia & Leo's family");
  assert.equal(householdName(["Ava", "Mia", "Leo"]), "Ava, Mia & Leo's family");
  assert.equal(householdName(["James"]), "James' family");
  assert.equal(householdName(["Mia", "Mia"]), "Mia's family");
  assert.equal(householdName([]), "A family");
});

test("an adult household is the player", () => {
  const { householdName } = teamWords("adult");
  assert.equal(householdName(["Ava Reyes"]), "Ava");
  assert.equal(householdName(["  "]), "A player");
});

test("every kind has every word, and none says athletes or members", () => {
  const youthKeys = Object.keys(teamWords("youth")).sort();
  assert.deepEqual(Object.keys(teamWords("adult")).sort(), youthKeys);
  for (const kind of ["youth", "adult"] as const) {
    for (const [key, value] of Object.entries(teamWords(kind))) {
      if (typeof value === "string") assert.doesNotMatch(value, /athlete|member|guardian/i, `${kind}.${key}`);
    }
  }
});

test("names and possessives", () => {
  assert.equal(andNames(["Ava"]), "Ava");
  assert.equal(andNames(["Ava", "Leo"]), "Ava & Leo");
  assert.equal(andNames([" ", ""]), "");
  assert.equal(possessive("Ava"), "Ava's");
  assert.equal(possessive("Chris"), "Chris'");
});

test("a player on your own list", () => {
  assert.equal(_pl("youth", "Ava Smith"), "Ava");
  assert.equal(_pl(null, "Ava Smith"), "Ava");
  assert.equal(_pl("adult", "Ava Smith"), "You");
});

test("starting a team: one card per kind, and the age group's name", () => {
  assert.deepEqual(TEAM_KIND_CHOICES.map((c) => c.kind), [...TEAM_KINDS]);
  assert.equal(ageGroupLabel("youth"), "Age group");
  assert.equal(ageGroupLabel("adult"), "Division");
  assert.equal(ageGroupLabel(null), "Age group");
});

test("a team kind from a form is youth, adult or nothing", () => {
  assert.equal(parseTeamKind("youth"), "youth");
  assert.equal(parseTeamKind("adult"), "adult");
  assert.equal(parseTeamKind(""), null);
  assert.equal(parseTeamKind(null), null);
  assert.equal(parseTeamKind("Adult"), null);
});
