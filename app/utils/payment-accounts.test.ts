import { test } from "node:test";
import assert from "node:assert/strict";
import { accountLabel, cleanHandle, cleanVenmoHandle, cleanZelleHandle, providersPhrase, venmoPayLink } from "./payment-accounts.ts";

test("Venmo usernames, with or without the @ or a link", () => {
  assert.deepEqual(cleanVenmoHandle("@coach-sam"), { handle: "coach-sam" });
  assert.deepEqual(cleanVenmoHandle(" coach_sam "), { handle: "coach_sam" });
  assert.deepEqual(cleanVenmoHandle("https://venmo.com/u/coach-sam"), { handle: "coach-sam" });
  assert.deepEqual(cleanVenmoHandle("https://account.venmo.com/u/coach-sam?x=1"), { handle: "coach-sam" });
  assert.ok("error" in cleanVenmoHandle(""));
  assert.ok("error" in cleanVenmoHandle("coach sam"));
});

test("Zelle takes an email or a US phone number", () => {
  assert.deepEqual(cleanZelleHandle(" Coach@Example.com "), { handle: "coach@example.com" });
  assert.deepEqual(cleanZelleHandle("555-123-4567"), { handle: "(555) 123-4567" });
  assert.deepEqual(cleanZelleHandle("+1 (555) 123 4567"), { handle: "(555) 123-4567" });
  assert.ok("error" in cleanZelleHandle(""));
  assert.ok("error" in cleanZelleHandle("coach@example"));
  assert.ok("error" in cleanZelleHandle("555-1234"));
  assert.ok("error" in cleanZelleHandle("call 555 123 4567"));
  assert.deepEqual(cleanHandle("zelle", "5551234567"), { handle: "(555) 123-4567" });
  assert.deepEqual(cleanHandle("venmo", "@a-b"), { handle: "a-b" });
});

test("labels and the pay link", () => {
  assert.equal(accountLabel({ provider: "venmo", handle: "coach-sam" }), "@coach-sam");
  assert.equal(accountLabel({ provider: "zelle", handle: "coach@example.com" }), "coach@example.com");
  assert.equal(
    venmoPayLink("coach-sam", 8550, "Thunder · invoice #3"),
    "https://venmo.com/coach-sam?txn=pay&amount=85.50&note=Thunder%20%C2%B7%20invoice%20%233&audience=private"
  );
  assert.equal(providersPhrase([]), null);
  assert.equal(providersPhrase([{ provider: "zelle" }, { provider: "venmo" }, { provider: "venmo" }]), "Venmo or Zelle");
});
