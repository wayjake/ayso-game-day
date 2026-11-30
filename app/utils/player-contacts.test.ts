import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAdultContacts, readAdultContactsForm, type AdultContactsForm } from "./player-contacts.ts";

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
