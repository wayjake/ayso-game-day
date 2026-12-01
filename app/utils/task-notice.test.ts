import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTaskNotice, serializeTaskNotice, type TaskNotice } from "./task-notice.ts";

const notice: TaskNotice = {
  items: [
    { taskId: "a", title: "Uniform fee", dueDate: "2026-12-10", kidNames: [] },
    { taskId: "b", title: "Code of conduct", dueDate: null, kidNames: ["Leo"] },
  ],
  more: 2,
};

test("a card round-trips through its stored form", () => {
  assert.deepEqual(parseTaskNotice(serializeTaskNotice(notice)), notice);
});

test("messages without a card read as null", () => {
  assert.equal(parseTaskNotice(null), null);
  assert.equal(parseTaskNotice(""), null);
  assert.equal(parseTaskNotice("not json"), null);
  assert.equal(parseTaskNotice("[1,2]"), null);
  assert.equal(parseTaskNotice('{"items":"x"}'), null);
});

test("a malformed item drops the whole card rather than showing half of it", () => {
  assert.equal(parseTaskNotice('{"items":[{"taskId":"a"}],"more":0}'), null);
});

test("the card keeps at most the item cap and counts the rest as more", () => {
  const items = Array.from({ length: 35 }, (_, i) => ({ taskId: `t${i}`, title: `T${i}`, dueDate: null, kidNames: [] }));
  const parsed = parseTaskNotice(JSON.stringify({ items, more: 0 }))!;
  assert.equal(parsed.items.length, 30);
  assert.equal(parsed.more, 5);
});
