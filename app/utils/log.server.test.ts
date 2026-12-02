import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { clipText, errorFields, refOf, timed, timedRoute } from "./log.server.ts";

// Captures what logEvent writes, one parsed JSON object per line
function capture() {
  const lines: { level: string; line: Record<string, unknown> }[] = [];
  const write = (level: string) => (text: string) => lines.push({ level, line: JSON.parse(text) });
  const info = mock.method(console, "info", write("info"));
  const warn = mock.method(console, "warn", write("warn"));
  const error = mock.method(console, "error", write("error"));
  return {
    lines,
    restore: () => {
      void info;
      void warn;
      void error;
      mock.restoreAll();
    },
  };
}

test("refOf is stable, case and space insensitive, and never the email itself", () => {
  assert.equal(refOf("Pat@Example.com "), refOf("pat@example.com"));
  assert.notEqual(refOf("pat@example.com"), refOf("chen@example.com"));
  assert.match(refOf("pat@example.com")!, /^[0-9a-f]{12}$/);
  assert.equal(refOf(null), null);
  assert.equal(refOf(""), null);
});

test("clipText cuts long text and leaves short text alone", () => {
  assert.equal(clipText("short", 10), "short");
  assert.equal(clipText("abcdefghij", 4), "abcd…");
  assert.equal(clipText(""), null);
  assert.equal(clipText(undefined), null);
});

test("errorFields keeps the name, message and top of the stack", () => {
  const error = new TypeError("Failed to fetch");
  const fields = errorFields(error);
  assert.equal(fields.error_name, "TypeError");
  assert.equal(fields.error_message, "Failed to fetch");
  assert.match(String(fields.error_stack), /TypeError: Failed to fetch/);
  assert.deepEqual(errorFields("plain"), { error_message: "plain" });
});

test("timed logs ok with a duration and returns the value", async () => {
  const log = capture();
  try {
    const value = await timed("loader.test", { team: "t1" }, async () => 42);
    assert.equal(value, 42);
    const [entry] = log.lines;
    assert.equal(entry.level, "info");
    assert.equal(entry.line.event, "loader.test");
    assert.equal(entry.line.team, "t1");
    assert.equal(entry.line.outcome, "ok");
    assert.equal(typeof entry.line.ms, "number");
  } finally {
    log.restore();
  }
});

test("timed logs a thrown Response as a response, not an error", async () => {
  const log = capture();
  try {
    await assert.rejects(
      timed("loader.test", {}, async () => {
        throw new Response(null, { status: 302, headers: { location: "/user/login" } });
      })
    );
    const [entry] = log.lines;
    assert.equal(entry.level, "info");
    assert.equal(entry.line.outcome, "response");
    assert.equal(entry.line.status, 302);
    assert.equal(entry.line.location, "/user/login");
  } finally {
    log.restore();
  }
});

test("timed logs a real failure as an error and rethrows it", async () => {
  const log = capture();
  try {
    await assert.rejects(
      timed("action.test", {}, async () => {
        throw new Error("db down");
      }),
      /db down/
    );
    const [entry] = log.lines;
    assert.equal(entry.level, "error");
    assert.equal(entry.line.outcome, "throw");
    assert.equal(entry.line.error_message, "db down");
  } finally {
    log.restore();
  }
});

test("timedRoute wraps a route function and keeps its arguments and result", async () => {
  const log = capture();
  try {
    const route = timedRoute("loader.wrapped", async (args: { id: string }) => ({ id: args.id }));
    assert.deepEqual(await route({ id: "x" }), { id: "x" });
    assert.equal(log.lines[0].line.event, "loader.wrapped");
  } finally {
    log.restore();
  }
});
