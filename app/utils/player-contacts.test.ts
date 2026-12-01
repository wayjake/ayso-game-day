import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAdultContacts, readAdultContactsForm, readRelationship, relationshipChoices, type AdultContactsForm } from "./player-contacts.ts";

const blank: AdultContactsForm = { email: "", phone: "", emergencyName: "", emergencyPhone: "", emergencyEmail: "" };
const parse = (f: Partial<AdultContactsForm>) => parseAdultContacts({ ...blank, ...f });

test("everything is optional", () => {
  assert.deepEqual(parse({}), { values: { email: null, phone: null, emergency: null } });
});

test("the player's email is lowercased and checked", () => {
  assert.deepEqual(parse({ email: "Ava@Example.com", phone: "555 0100" }), { values: { email: "ava@example.com", phone: "555 0100", emergency: null } });
  assert.deepEqual(parse({ email: "ava@" }), { error: "Enter a valid email address for the player.", field: "email" });
});

test("an emergency contact needs a name and a way to reach them", () => {
  assert.equal((parse({ emergencyPhone: "555" }) as any).field, "emergencyName");
  assert.equal((parse({ emergencyName: "Sam" }) as any).field, "emergencyPhone");
  assert.deepEqual(parse({ emergencyName: "Sam", emergencyPhone: "555" }), {
    values: { email: null, phone: null, emergency: { name: "Sam", phone: "555", email: null } },
  });
  assert.equal((parse({ emergencyName: "Sam", emergencyEmail: "nope" }) as any).field, "emergencyEmail");
});

test("the emergency contact can't share the player's email", () => {
  assert.equal((parse({ email: "a@b.co", emergencyName: "Sam", emergencyEmail: "A@B.co" }) as any).field, "emergencyEmail");
});

test("long values are refused", () => {
  assert.equal((parse({ phone: "5".repeat(121) }) as any).field, "phone");
});

test("reads and trims the form", () => {
  const fd = new Map(Object.entries({ email: "  a@b.co ", emergencyName: " Sam " }));
  assert.deepEqual(readAdultContactsForm(fd), { ...blank, email: "a@b.co", emergencyName: "Sam" });
});

test("contacts pages: youth teams offer every relationship, adult teams emergency only", () => {
  assert.deepEqual(relationshipChoices("youth").map((c) => c.value), ["parent", "guardian", "self", "emergency"]);
  assert.deepEqual(relationshipChoices("adult").map((c) => c.value), ["emergency"]);
  // A contact keeps what it already is
  assert.deepEqual(relationshipChoices("adult", "self").map((c) => c.value), ["self", "emergency"]);
  assert.deepEqual(relationshipChoices("adult", "parent").map((c) => c.value), ["parent", "emergency"]);
  assert.deepEqual(relationshipChoices("youth", "nonsense").map((c) => c.value), ["parent", "guardian", "self", "emergency"]);
});

test("contacts pages: reading the relationship", () => {
  assert.deepEqual(readRelationship("youth", ""), { relationship: null });
  assert.deepEqual(readRelationship("youth", "parent"), { relationship: "parent" });
  assert.deepEqual(readRelationship("adult", "emergency"), { relationship: "emergency" });
  assert.ok("error" in readRelationship("adult", "parent"));
  assert.ok("error" in readRelationship("adult", ""));
  assert.deepEqual(readRelationship("adult", "parent", "parent"), { relationship: "parent" });
  assert.ok("error" in readRelationship("youth", "cousin"));
});
