// Guardian rows outlive the access they give. A guest's family drops out the
// day after the guest's last day (guests.ts), and on an adult team only the
// player's own account counts (grantsAccess in access-filters.server.ts,
// roadmap Decision 3). Both are worked out on read, so every place that reads
// `guardians` has to decide: filter with currentGuardian() (both rules), or
// currentPlayer() plus grantsAccess() on a join, or keep the rows on purpose.
// This test makes a new reader make that choice, by failing until its file is
// listed below.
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
  "utils/family.server.ts": "getKids, isParent and the parent id lists leave archived guests and rows the team's kind doesn't count out",
  "utils/guests.server.ts": "the helpers themselves",
  "utils/messages.server.ts": "who's on the team leaves them out; kids' names on old threads keep them",
  "utils/feed.server.ts": "leaves them out",
  "utils/realtime.server.ts": "leaves them out",
  "utils/magic-link.server.ts": "leaves them out, so a sign-in link can't bring them back",
  "utils/parent-invites.server.ts": "links only current kids through contacts the kind allows; the Families list counts only granting rows; the rest only compares links",
  "utils/inbound-email.server.ts": "finds the account behind an email for staff's records",
  "utils/billing.server.ts": "Finances keeps past guests so they can be billed; invoice pushes leave them out. Family grouping still reads every row (adult teams: Phase 2 step 2)",
  "utils/ledger.server.ts": "Finances keeps past guests",
  "utils/payment-accounts.server.ts": "matching a Venmo or Zelle payment to a family, past guests included",
  "routes/team.messages.thread.tsx": "kids' names on a thread, for staff",
  "routes/team.rsvps.tsx": "on-the-app marks from granting rows, for players already limited to that day",
};

const READS = /\b(?:from|innerJoin|leftJoin|insert)\(guardians\b|selectDistinct\(\{[^}]*guardians\./;

test("every reader of guardians has decided about archived guests and the team's kind", () => {
  const found = sourceFiles(APP)
    .filter((path) => READS.test(readFileSync(path, "utf8")))
    .map((path) => relative(APP, path))
    .filter((name) => !(name in REVIEWED) && name !== "db/schema.ts");
  assert.deepEqual(found, [], "Filter with currentGuardian() (guests.server.ts), or currentPlayer() plus grantsAccess(), then list the file in REVIEWED");
});
