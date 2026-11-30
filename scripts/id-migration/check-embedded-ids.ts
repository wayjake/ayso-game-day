// Checks the ids stored inside a value, on a database that's already been
// migrated (so _id_map is gone and verify.ts can't run): the kids in
// ledger_claims.player_ids and the players or staff member in
// ledger_invoices.family_key. Read-only. Run it on a local copy made with
// copy-db.ts, never on production itself.
//
//   node scripts/id-migration/check-embedded-ids.ts copy.db
//
// Reports:
// - a claim whose player_ids isn't a JSON array of ids, is empty, repeats a
//   kid, or names a player that doesn't exist (or is on another team);
// - a family_key that's NULL or empty, isn't players: or staff:, names a
//   player or user that doesn't exist (or a player on another team), repeats
//   a player, or isn't sorted the way teamFamilies sorts it (compareIds).
// A missing player isn't necessarily damage: a player with no ledger entries
// of their own can be removed after their sibling's claim or invoice. The
// rows are listed so they can be looked at.
//
// ledger_venmo_payments.family_key holds family keys too, but it came after
// the id migration (0025) and was only ever written with UUIDs, so it isn't
// checked here.

// @ts-expect-error The installed @types/node (20) predates node:sqlite; run these with Node 22.5+.
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { compareIds, parseId } from "../../app/utils/ids.ts";

const [path] = process.argv.slice(2);
if (!path || /^(libsql|https?|wss?):/.test(path)) throw new Error("usage: check-embedded-ids.ts <local copy.db>");
if (!existsSync(path)) throw new Error(`${path} doesn't exist`);

const db = new DatabaseSync(path, { readOnly: true });
const all = <T,>(sql: string) => db.prepare(sql).all() as T[];

const playerTeam = new Map(all<{ id: string; team_id: string }>(`SELECT id, team_id FROM players`).map((p) => [p.id, p.team_id]));
const userIds = new Set(all<{ id: string }>(`SELECT id FROM users`).map((u) => u.id));

const problems: string[] = [];
const report = (what: string, issues: string[]) => {
  if (issues.length) problems.push(`${what}\n${issues.map((i) => `    ${i}`).join("\n")}`);
};

// Players named in a value: missing ones, ones on another team, repeats
function playerIssues(ids: string[], teamId: string) {
  const issues: string[] = [];
  const bad = ids.filter((id) => parseId(id) !== id);
  if (bad.length) issues.push(`not ids: ${bad.join(", ")}`);
  const missing = ids.filter((id) => !bad.includes(id) && !playerTeam.has(id));
  if (missing.length) issues.push(`no such player: ${missing.join(", ")}`);
  const elsewhere = ids.filter((id) => playerTeam.has(id) && playerTeam.get(id) !== teamId);
  if (elsewhere.length) issues.push(`player on another team: ${elsewhere.join(", ")}`);
  if (new Set(ids).size !== ids.length) issues.push("repeats a player");
  return issues;
}

const claims = all<{ id: string; team_id: string; player_ids: string | null; status: string; created_at: string }>(
  `SELECT id, team_id, player_ids, status, created_at FROM ledger_claims ORDER BY id`,
);
const claimIssues: string[] = [];
for (const c of claims) {
  const where = `claim ${c.id} (${c.status}, ${c.created_at}) ${JSON.stringify(c.player_ids)}`;
  if (c.player_ids === null) {
    claimIssues.push(`${where}: NULL`);
    continue;
  }
  let ids: unknown;
  try {
    ids = JSON.parse(c.player_ids);
  } catch {
    claimIssues.push(`${where}: not JSON`);
    continue;
  }
  if (!Array.isArray(ids) || ids.some((v) => typeof v !== "string")) {
    claimIssues.push(`${where}: not a JSON array of ids`);
    continue;
  }
  if (ids.length === 0) claimIssues.push(`${where}: no kids`);
  for (const issue of playerIssues(ids, c.team_id)) claimIssues.push(`${where}: ${issue}`);
}
report(`ledger_claims.player_ids: ${claimIssues.length} problems in ${claims.length} claims`, claimIssues);

const invoices = all<{ id: string; team_id: string; number: number; family_key: string | null; family_name: string }>(
  `SELECT id, team_id, number, family_key, family_name FROM ledger_invoices ORDER BY id`,
);
const keyIssues: string[] = [];
for (const inv of invoices) {
  const where = `invoice #${inv.number} ${inv.id} (${inv.family_name}) ${JSON.stringify(inv.family_key)}`;
  const key = inv.family_key;
  if (key === null || key === "") {
    keyIssues.push(`${where}: ${key === null ? "NULL" : "empty"}`);
  } else if (key.startsWith("staff:")) {
    const id = key.slice(6);
    if (parseId(id) !== id) keyIssues.push(`${where}: not a user id`);
    else if (!userIds.has(id)) keyIssues.push(`${where}: no such user`);
  } else if (key.startsWith("players:")) {
    const ids = key.slice(8).split(",");
    if (ids.length === 1 && ids[0] === "") {
      keyIssues.push(`${where}: no players`);
      continue;
    }
    for (const issue of playerIssues(ids, inv.team_id)) keyIssues.push(`${where}: ${issue}`);
    const sorted = [...ids].sort(compareIds);
    if (sorted.some((id, i) => id !== ids[i])) keyIssues.push(`${where}: not sorted the way teamFamilies sorts it`);
  } else {
    keyIssues.push(`${where}: neither players: nor staff:`);
  }
}
report(`ledger_invoices.family_key: ${keyIssues.length} problems in ${invoices.length} invoices`, keyIssues);

const counts = (rows: { n: number }[]) => rows[0].n;
console.log(
  `${claims.length} claims (${counts(all(`SELECT count(*) n FROM ledger_claims WHERE json_valid(player_ids) AND json_array_length(player_ids) > 1`))} with more than one kid), ` +
    `${invoices.length} invoices (${counts(all(`SELECT count(*) n FROM ledger_invoices WHERE family_key LIKE 'staff:%'`))} staff, ` +
    `${counts(all(`SELECT count(*) n FROM ledger_invoices WHERE family_key LIKE 'players:%,%'`))} with more than one player)`,
);
if (problems.length) {
  console.log(problems.map((p) => `✗ ${p}`).join("\n"));
  process.exit(1);
}
console.log("✓ all good");
