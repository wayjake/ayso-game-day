// One-off, after migration 0033: each team's Venmo handle and forwarding
// token (teams.venmo_handle / venmo_email_token) become a payment_accounts row,
// so the Venmo address coaches already forward to keeps working. Safe to run
// again: a team that already has that Venmo account is skipped.
//
//   node scripts/backfill-payment-accounts.ts                      # data/dev.db
//   node scripts/backfill-payment-accounts.ts --db=file:other.db
//   node scripts/backfill-payment-accounts.ts --prod [--write]     # TURSO_PROD_URL/TOKEN from the env
//
// Without --write it only prints what it would do.
import { createClient } from "@libsql/client";
import { newId } from "../app/utils/ids.ts";

const args = process.argv.slice(2);
const prod = args.includes("--prod");
const write = args.includes("--write") || !prod;
const url = prod ? process.env.TURSO_PROD_URL : args.find((a) => a.startsWith("--db="))?.slice(5) ?? "file:./data/dev.db";
if (!url) throw new Error("No database URL");
const client = createClient({ url, authToken: prod ? process.env.TURSO_PROD_TOKEN : undefined });

const teams = await client.execute(
  `select t.id, t.name, t.venmo_handle, t.venmo_email_token, t.coach_id from teams t
   where t.venmo_handle is not null
     and not exists (select 1 from payment_accounts a where a.team_id = t.id and a.provider = 'venmo' and lower(a.handle) = lower(t.venmo_handle))`
);
console.log(`${prod ? "prod" : url}: ${teams.rows.length} team(s) to copy`);
for (const t of teams.rows) {
  console.log(`  ${t.name}: @${t.venmo_handle}${t.venmo_email_token ? " with its forwarding address" : ""}`);
  if (!write) continue;
  await client.execute({
    sql: `insert into payment_accounts (id, team_id, provider, handle, email_token, created_by) values (?, ?, 'venmo', ?, ?, ?)`,
    args: [newId(), t.id, t.venmo_handle, t.venmo_email_token, t.coach_id],
  });
}
console.log(write ? "Done." : "Dry run: add --write to copy them.");
