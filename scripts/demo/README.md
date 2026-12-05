# Demo data for UX screens

Fills a local database with one fictional team, the Riverside Rockets (U12, 9v9,
Fall 2026), so every screen has something realistic on it for screenshots and
design reviews: roster and families, games, practices and a tournament, RSVPs,
jobs, team chat, a direct thread, a group and a channel, an announcement, the
photo feed, tasks, and Finances (expenses, invoices, payments, a claim and a
Venmo email waiting to be matched).

**It erases every table first** (except formations, positions and the migration
log). Run it in a worktree with its own copy of `data/dev.db`, never the main
checkout's unless you mean to lose that data.

```sh
npx tsx scripts/demo/seed.ts          # seeds data/dev.db, prints the ids worth opening
npx tsx scripts/demo/paylink.ts       # prints one family's /pay link
```

- `guard.ts` runs before anything from `app/`: it refuses to start when
  `TURSO_URL`/`TURSO_TOKEN` are set or `DATABASE_URL` isn't a `file:` URL, and it
  unsets the Resend, VAPID and Ably keys so sending invoices emails and pushes
  nothing.
- Pay links in the invoices use `DEMO_APP_URL` (default `http://localhost:5173`),
  so set it to the dev server you'll screenshot.
- The feed photos are the SVGs in `assets/`. The seed copies them to
  `public/demo/` (gitignored) and the posts point at `/demo/<name>.svg`.
- Dates are fixed around early December 2026, so "next game" and "past" are
  relative to that. Move them if the screens need to look current later.
- The schema moves on: if the seed fails on a column, fix the seed to match.

## Logins

Every password is `Testing123`.

| Who | Email |
|---|---|
| Coach (owner) | `coach@demo.benchtalk.app` (Sam Ortega) |
| Assistant coach | `priya@demo.benchtalk.app` |
| Coach who handles money | `dana@demo.benchtalk.app` |
| Parent | `jordan.kim@example.com` (Mia Kim's family) |
| Parent | `maria.lopez@example.com` (Ava and Ruby Lopez) |
