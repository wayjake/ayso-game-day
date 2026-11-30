// Guest players (guests.ts): once a guest's last day passes, their family must
// drop out of everything on the team. Who's a family comes from `guardians`
// rows, which stay after that, so every place that reads them has to decide:
// leave archived guests out (currentGuardian / currentPlayer in
// guests.server.ts), or keep them on purpose. This test makes a new reader of
// `guardians` make that choice, by failing until its file is listed below.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const APP = join(import.meta.dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(e.name) && !e.name.endsWith(".test.ts") ? [path] : [];
  });
}

// Each file that reads guardians, and why it's right about guests
const REVIEWED: Record<string, string> = {
  "utils/family.server.ts": "getKids, isParent and the parent id lists leave archived guests out",
  "utils/guests.server.ts": "the helpers themselves",
  "utils/messages.server.ts": "who's on the team leaves them out; kids' names on old threads keep them",
  "utils/feed.server.ts": "leaves them out",
  "utils/realtime.server.ts": "leaves them out",
  "utils/magic-link.server.ts": "leaves them out, so a sign-in link can't bring them back",
  "utils/parent-invites.server.ts": "links only current kids; the rest only compares links",
  "utils/inbound-email.server.ts": "finds the account behind an email for staff's records",
  "utils/billing.server.ts": "Finances keeps past guests so they can be billed; invoice pushes leave them out",
  "utils/ledger.server.ts": "Finances keeps past guests",
  "utils/payment-accounts.server.ts": "matching a Venmo or Zelle payment to a family, past guests included",
  "routes/team.messages.thread.tsx": "kids' names on a thread, for staff",
  "routes/team.rsvps.tsx": "on-the-app marks for players already limited to that day",
};

const READS = /\b(?:from|innerJoin|leftJoin|insert)\(guardians\b|selectDistinct\(\{[^}]*guardians\./;

test("every reader of guardians has decided what to do with archived guests", () => {
  const found = sourceFiles(APP)
    .filter((path) => READS.test(readFileSync(path, "utf8")))
    .map((path) => relative(APP, path))
    .filter((name) => !(name in REVIEWED) && name !== "db/schema.ts");
  assert.deepEqual(found, [], "Add a currentGuardian()/currentPlayer() filter (guests.server.ts), then list the file in REVIEWED");
});
