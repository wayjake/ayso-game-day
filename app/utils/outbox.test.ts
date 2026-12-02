import { test } from "node:test";
import assert from "node:assert/strict";
import {
  failureText,
  newClientId,
  outboxReducer,
  outcomeOf,
  outgoingFor,
  revive,
  type OutboxItem,
} from "./outbox.ts";

const base: OutboxItem = {
  clientId: "11111111-aaaa-4bbb-8ccc-000000000001",
  conversationId: "conv-1",
  actionPath: "/family/messages/conv-1",
  body: "Practice moved to 5",
  replyTo: null,
  alsoEmail: false,
  status: "queued",
  failure: null,
  error: null,
  createdAt: "2026-12-02T10:00:00.000Z",
};

test("outcomeOf reads each kind of response", () => {
  assert.deepEqual(outcomeOf({ ok: true, id: "m1", clientId: "c", emailError: null }), { ok: true, id: "m1" });
  assert.deepEqual(outcomeOf({ ok: true }), { ok: true, id: null });
  assert.deepEqual(outcomeOf({ failed: "network" }), { ok: false, failure: "network", error: null });
  assert.deepEqual(outcomeOf({ failed: "server", error: null }), { ok: false, failure: "server", error: null });
  assert.deepEqual(outcomeOf({ error: "You can't post here" }), { ok: false, failure: "rejected", error: "You can't post here" });
  // Nothing recognisable (an empty response, a redirect) is a failure the user can retry
  assert.deepEqual(outcomeOf(undefined), { ok: false, failure: "server", error: null });
  assert.deepEqual(outcomeOf("oops"), { ok: false, failure: "server", error: null });
});

test("a send goes queued, sending, sent", () => {
  let items = outboxReducer([], { type: "add", item: base });
  items = outboxReducer(items, { type: "sending", clientId: base.clientId });
  assert.equal(items[0].status, "sending");
  items = outboxReducer(items, { type: "result", clientId: base.clientId, outcome: { ok: true, id: "m1" } });
  assert.equal(items[0].status, "sent");
  assert.equal(items[0].failure, null);
});

test("a result only lands on a send that is in flight", () => {
  const queued = outboxReducer([], { type: "add", item: base });
  // Still queued (the watcher hasn't started it): a stale result is ignored
  assert.equal(outboxReducer(queued, { type: "result", clientId: base.clientId, outcome: { ok: true, id: "m1" } }), queued);
  // Unknown id: nothing changes, same array back
  assert.equal(outboxReducer(queued, { type: "sending", clientId: "nope" }), queued);
});

test("a failed send can be retried, and the retry keeps its id", () => {
  let items = outboxReducer([], { type: "add", item: base });
  items = outboxReducer(items, { type: "sending", clientId: base.clientId });
  items = outboxReducer(items, { type: "result", clientId: base.clientId, outcome: { ok: false, failure: "network", error: null } });
  assert.equal(items[0].status, "failed");
  assert.equal(items[0].failure, "network");
  items = outboxReducer(items, { type: "retry", clientId: base.clientId });
  assert.equal(items[0].status, "queued");
  assert.equal(items[0].failure, null);
  assert.equal(items[0].clientId, base.clientId);
});

test("only a failed send can be retried", () => {
  const sending = { ...base, status: "sending" as const };
  const items = [sending];
  assert.equal(outboxReducer(items, { type: "retry", clientId: base.clientId }), items);
});

test("remove and delivered take items out, and do nothing when there's nothing to take", () => {
  const a = { ...base, clientId: "aaaaaaaa-0001" };
  const b = { ...base, clientId: "bbbbbbbb-0002" };
  const items = [a, b];
  assert.deepEqual(outboxReducer(items, { type: "remove", clientId: "aaaaaaaa-0001" }), [b]);
  assert.deepEqual(outboxReducer(items, { type: "delivered", clientIds: ["bbbbbbbb-0002", "zzz"] }), [a]);
  assert.equal(outboxReducer(items, { type: "delivered", clientIds: ["zzz"] }), items);
  assert.equal(outboxReducer(items, { type: "remove", clientId: "zzz" }), items);
});

test("outgoingFor shows only this thread's sends the list doesn't have yet, oldest first", () => {
  const later = { ...base, clientId: "later-0001", createdAt: "2026-12-02T10:05:00.000Z" };
  const reply = { ...base, clientId: "reply-0001", replyTo: "root-1" };
  const elsewhere = { ...base, clientId: "other-0001", conversationId: "conv-2" };
  const gone = { ...base, clientId: "gone-0001" };
  const items = [later, base, reply, elsewhere, gone];
  const main = outgoingFor(items, { conversationId: "conv-1", replyTo: null }, new Set(["gone-0001"]));
  assert.deepEqual(main.map((i) => i.clientId), [base.clientId, "later-0001"]);
  const thread = outgoingFor(items, { conversationId: "conv-1", replyTo: "root-1" }, new Set());
  assert.deepEqual(thread.map((i) => i.clientId), ["reply-0001"]);
});

test("revive drops delivered sends and turns sends cut off by a reload into failures", () => {
  const saved = [
    { ...base, clientId: "sent-0001", status: "sent" },
    { ...base, clientId: "queued-0001", status: "queued" },
    { ...base, clientId: "sending-0001", status: "sending" },
    { ...base, clientId: "failed-0001", status: "failed", failure: "network", error: null },
  ];
  const revived = revive(saved);
  assert.deepEqual(
    revived.map((i) => [i.clientId, i.status, i.failure]),
    [
      ["queued-0001", "failed", "interrupted"],
      ["sending-0001", "failed", "interrupted"],
      ["failed-0001", "failed", "network"],
    ]
  );
});

test("revive ignores what isn't a send", () => {
  assert.deepEqual(revive(null), []);
  assert.deepEqual(revive("[]"), []);
  assert.deepEqual(revive([null, 3, { clientId: "x" }, { ...base, status: "banana" }]), []);
});

test("failure wording says what happened and whether it went by email too", () => {
  assert.equal(failureText({ failure: "network", error: null, alsoEmail: false }), "No connection, so it wasn't sent.");
  assert.equal(
    failureText({ failure: "network", error: null, alsoEmail: true }),
    "No connection, so it wasn't sent. It didn't go by email either."
  );
  assert.equal(failureText({ failure: "rejected", error: "You can't post here", alsoEmail: false }), "You can't post here");
  assert.match(failureText({ failure: "server", error: null, alsoEmail: false }), /won't post it twice/);
});

test("newClientId makes distinct UUID-shaped ids the server accepts", () => {
  const ids = new Set(Array.from({ length: 200 }, () => newClientId()));
  assert.equal(ids.size, 200);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
