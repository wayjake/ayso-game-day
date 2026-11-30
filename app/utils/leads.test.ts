import { test } from "node:test";
import assert from "node:assert/strict";
import { isSpam, leadEmail, readLeadForm, type LeadPayload } from "./leads.ts";

const form = (values: Record<string, string>) => ({ get: (k: string) => values[k] ?? null });

const good = {
  name: "  Dana   Reyes ",
  email: "Dana@Example.org",
  role: "Registrar",
  orgName: "Westside Soccer",
  orgType: "league",
  teamCount: "21–50",
  ages: "youth",
  city: "Portland",
  state: "OR",
  nextSeason: "August",
};

test("reads a complete form, tidying spaces and lowercasing the email", () => {
  const r = readLeadForm(form(good));
  assert.ok("values" in r);
  assert.equal(r.values.name, "Dana Reyes");
  assert.equal(r.values.email, "dana@example.org");
  assert.equal(r.values.phone, null);
  assert.equal(r.values.notes, null);
});

test("each required field is asked for", () => {
  for (const field of ["name", "email", "role", "orgName", "orgType", "teamCount", "ages", "city", "state", "nextSeason"]) {
    const r = readLeadForm(form({ ...good, [field]: "" }));
    assert.ok("error" in r, field);
    assert.equal(r.field, field);
  }
});

test("choices outside the lists are refused", () => {
  assert.ok("error" in readLeadForm(form({ ...good, orgType: "empire" })));
  assert.ok("error" in readLeadForm(form({ ...good, teamCount: "1000" })));
  assert.ok("error" in readLeadForm(form({ ...good, ages: "senior" })));
  assert.ok("error" in readLeadForm(form({ ...good, email: "not an email" })));
});

test("notes keep their line breaks, short fields don't", () => {
  const r = readLeadForm(form({ ...good, notes: "Line one\nLine two", role: "Board\nmember" }));
  assert.ok("values" in r);
  assert.equal(r.values.notes, "Line one\nLine two");
  assert.equal(r.values.role, "Board member");
});

test("the honeypot field marks spam", () => {
  assert.equal(isSpam(form({})), false);
  assert.equal(isSpam(form({ website: "http://spam" })), true);
});

test("the email escapes what people typed and keeps the subject on one line", () => {
  const r = readLeadForm(form({ ...good, orgName: "<b>Westside</b>", notes: "Hi & bye" }));
  assert.ok("values" in r);
  const lead: LeadPayload = { ...r.values, orgName: "A\r\nB <x>", source: "clubs", submittedAt: "2026-11-30T12:00:00.000Z", userAgent: null };
  const email = leadEmail(lead);
  assert.ok(!/[\r\n]/.test(email.subject));
  assert.match(email.subject, /League lead|league lead/);
  assert.ok(email.html.includes("&lt;x&gt;"));
  assert.ok(email.html.includes("Hi &amp; bye"));
  assert.ok(!email.html.includes("<x>"));
  assert.ok(email.text.includes("Anything else: Hi & bye"));
});
