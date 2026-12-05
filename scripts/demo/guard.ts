// Imported first by the demo scripts, before anything from app/, so it runs
// before app/db picks a database. The seed erases every table, so it must only
// ever reach a local SQLite file.
const url = process.env.DATABASE_URL || "file:./data/dev.db";

if (process.env.TURSO_URL || process.env.TURSO_TOKEN) {
  console.error("TURSO_URL/TURSO_TOKEN are set, so app/db would write to Turso. Unset them and run again.");
  process.exit(1);
}
if (!url.startsWith("file:")) {
  console.error(`DATABASE_URL must be a local file (file:...), not ${url}`);
  process.exit(1);
}
if (process.env.NODE_ENV === "production") {
  console.error("Refusing to run with NODE_ENV=production.");
  process.exit(1);
}

process.env.DATABASE_URL = url;
// Sending invoices and payments would otherwise email and push. The demo is
// for screenshots, so nothing leaves the machine.
for (const key of ["RESEND_API_KEY", "VAPID_PRIVATE_KEY", "ABLY_API_KEY"]) delete process.env[key];

export const demoDbUrl = url;
export const demoAppUrl = process.env.DEMO_APP_URL || "http://localhost:5173";
