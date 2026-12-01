# Roadmap: onboarding

Drafted 2026-11-29. This covers how each kind of person first arrives at BenchTalk, top down: clubs and leagues, then coaches, then families and players. Each phase builds on the one before. Decisions marked **Decide** are still open and each has a recommended default. Once one is decided, change "Decide" to "Decided <date>" and move on.

## Where things stand

- **Coaches** sign up on one page, `/user/signup`. It asks for name, email, password, team name, format and region, and `createUser` makes the team in the same step. More teams come from `/dashboard/teams/new`. The home page CTA is a GET form that pre-fills signup.
- **Families** can't sign themselves up. They get in three ways: a parent invite (`/join/:code`), a magic link (which works only if the email is on a player's contacts), or a coach invite that also links their kids. Someone who arrives cold has nowhere to go.
- **Clubs and leagues** have no path at all.
- **Every team is a youth team.** A player is a name. Their family is whatever emails sit on their `contacts`, and a parent account reaches a player through a `guardians` row. Invites, magic links, direct threads, households, jobs, invoices, payment matching and guests all key off contact emails and guardian rows.
- `contacts.relationship` already allows `self`, but nothing treats it specially (only `emergency` is). Prod on 2026-11-29: 12 teams, 73 players, 19 contacts, all `parent`, no `self`. 3 emails are shared by more than one player on a team (siblings).
- "Family" or "families" appears about 1,170 times across 93 route and component files. Pushes, emails, `{family}` invoice placeholders and job names ("Ava & Leo's family") add more.

## Decisions to lock

1. **How an adult player is stored.** **Decided 2026-11-30:** an adult player is a player whose own email is a `self` contact, and whose own account holds the `guardians` row. "No contacts" is what the coach sees, not what's stored. Everything keyed on contact email keeps working unchanged: invites, magic links, threads, invoices, payment matching, guests. What the team kind changes is what Add player asks for, which guardian rows grant access, and the words on screen. Alternative: give the player a `userId` column and build a second path through every feature. That costs far more and gains nothing.
2. **Team kind is per team, not per account.** **Decided 2026-11-30:** `teams.kind` set to `youth` or `adult`, not null, default `youth`. One person can be a parent on one team, a player on another and a coach on a third, so all wording is picked per team. URLs stay as they are (`/family/...`).
3. **Access comes from the contact, read each time, so switching loses nothing.** **Decided 2026-11-30:** whether a guardian row grants access is worked out on every read, from the team's kind and the player's contacts. On an adult team, a row counts only if the account's email is the player's `self` contact. On a youth team, it counts unless it is. Nothing about access is stored on the row, so editing a contact's relationship, or switching the team's kind, takes effect at once and can't drift. Switching never deletes players, contacts, guardian rows, conversations or ledger entries. The only thing it writes is which contact is a player's `self` email, and switching back brings everything back.
4. **Where club leads go before the CRM exists.** **Decided 2026-11-30:** the main app writes each lead to a small outbox table, emails Jake, and once the CRM exists forwards it there and deletes the row. The main app only ever holds a write-only key to the CRM's intake, and the CRM never reads the app's database.
5. **What a family or player who arrives cold sees.** **Decided 2026-11-30:** "Your coach adds you", plus the magic-link form ("Enter the email your coach has"), plus a way to start a team instead. Self-serve joining with a team link comes in Phase 4.
6. **Coaches can be players on their own team.** **Decided 2026-11-30:** on an adult team, the owner or any staff member can also be a player, through a `self` contact with their own email, like anyone else. They RSVP, show up in lineups, owe shares and get invoices as a player, and keep their staff access. Staff access and player access stay separate: coaching never comes from a contact, and being a player never grants staff access.
7. **Adult teams have no parent contacts.** **Decided 2026-11-30:** an adult player has their own `self` email, optional emergency contacts, and optional **fans**: people the player adds to follow their games and other appearances. Add player, Edit player and the contacts pages don't offer "parent" on adult teams. Fans never get access to the team itself: no roster, RSVPs, chat, threads, invoices or tasks. What fans get (decided 2026-11-30), each built as its own feature:
   - **Newsletters**: email (and later text) updates from the team. Text needs SMS, which BenchTalk doesn't send yet, so they start as email.
   - **A public team calendar**: the team's games and events, read only, with no RSVPs or coach notes. A new public surface, not built yet.
   - **Live scores** once they exist, and **live streams** later.
   Whether fans ever sign in, how often they're mailed and how they unsubscribe are settled when the first of these is built.
   **Decided 2026-11-30: fans wait for their first feature.** Phase 2 doesn't store them. Every query that treats any non-emergency contact as family (invoices, payment matching, invites, threads) would have to learn to skip a `fan` value, and a fan with nothing to receive isn't worth that risk yet. The first fan feature adds the value along with a guard test like `guests-guard.test.ts`.

---

## Phase 1: The front door

Give each kind of person a door. Also fix the dead end for families who arrive cold.

**What people see**

- **Get started** (`/start`, linked from the home page's "Start free" and the nav) asks one question with three cards:
  - "I coach or manage a team" goes to coach signup.
  - "I'm a parent or player" goes to Join your team.
  - "I run a league or club" goes to `/clubs`.
  - `/user/signup` keeps working for links already out there and the home page CTA.
- **Join your team:** reuse `/user/magic-link` rather than building a second form, with a short intro added when it's reached from Get started.
  - "Your coach adds you to the team. Ask them for your invite link, or enter the email they have for you and we'll send a sign-in link."
  - Keep its current answer, which doesn't say whether an email was found ("If … is on a team roster, we've sent a sign-in link"). Saying "We couldn't find that email" would tell anyone which emails are on a kids' roster.
  - At the bottom: "Coaching a team? Start one free."
- **Clubs** (`/clubs`):
  - Headline along the lines of "Running a league or club?", then one short paragraph: one place for every team's schedule, messages and money. "We're working with a few clubs now. Tell us about yours."
  - Form fields:
    - your name, email, phone (optional), your role
    - organization name and type: league, club, school, rec department, other
    - number of teams, in ranges: 1–5, 6–20, 21–50, 50+
    - youth, adult or both
    - city and state
    - when the next season starts
    - what you use now (optional)
    - anything else (optional)
  - Then a thank-you state: "Thanks. We'll email you soon."
  - Spam: a honeypot field, a per-IP rate limit, and Vercel BotID if spam shows up.

**Lead contract (locks the CRM boundary now)**

- `leadOutbox` table in the main app: `id`, `payload` (JSON of the fields above plus `source`, `submittedAt`, `userAgent`), `forwardedAt`, `attempts`. It's append only, and a row is deleted once the CRM confirms receipt.
- Each submit emails Jake (Resend) the lead's name, organization and size.
- Once the CRM exists, the main app does `POST <CRM_URL>/api/intake/leads` with `Authorization: Bearer <CRM_INTAKE_KEY>`. That key can create leads and nothing else. The body is the payload as is, and the outbox `id` is the idempotency key. A failed forward stays in the outbox and is retried on the next submit (decided 2026-11-30: no scheduled retry for now).
- New env vars, added to Vercel when the CRM ships, not before: `CRM_URL`, `CRM_INTAKE_KEY`.

**Touches:** `home.tsx` (nav, CTAs), new `start.tsx` and `clubs.tsx`, an intro on `user.magic-link.tsx`, `routes.ts`, `schema.ts` (`leadOutbox`), and an email in `email.server.ts`.
**Migration:** additive (one new table).
**Depends on:** nothing. The `landing-coral` worktree has uncommitted edits to `home.tsx`, `ui.tsx` and `app.css`, so land or rebase on it before touching the home page.

---

## Phase 2: Youth and adult teams

Coaches choose the kind of team when they start one. Adult teams work end to end: players are invited, sign in, RSVP, message and pay as themselves.

**What coaches see**

- **Coach signup becomes three short steps** on one route (progressive, nothing saved until the end):
  1. **You:** name, email, password.
  2. **Your team:** two cards.
     - **Youth team.** "Kids play, and their families get the app: the schedule, messages and invoices."
     - **Adult team.** "Players get the app themselves. No family contacts, just each player's own email."
     - Under both: "You can change this later in Settings."
  3. **Team details:** name, format, season. Youth teams also see age group, plus league region and team number under "League details (optional)". Adult teams see division (optional) instead.
- **New team** (`/dashboard/teams/new`) asks the same team kind question with the same cards.
- **Add player and Edit player, on an adult team:** name, the player's email, phone, jersey number and positions. The email is stored as the player's `self` contact. There is no family section. Emergency contacts stay optional, under "Emergency contact". Fans come later (Decision 7).
- **Done 2026-11-30 (step 2):** Add player and Edit player on an adult team take the player's email and phone (their `self` contact) and one emergency contact (`AdultPlayerFields`, rules in `utils/player-contacts.ts`, pure and tested; saved by `player-contacts.server.ts`). Two players on a team can't share an email ("Each player needs their own email"), and the emergency contact can't use the player's. Billing's `teamFamilies`, jobs' `teamFamilies` and tasks' `siblingIds` make each adult player their own family, so neither a shared emergency contact nor a parent account left from a youth season merges two players. `/todo` and inbound email match only contacts the kind counts (an adult player's emergency contact isn't them). Checked on a copy of prod with one team switched to adult.
- **Families becomes Players** on adult teams: the same list, one row per player, with invite and resend.
- **Roster import** (AI and MCP) asks for the team kind and maps a single email column to `self` on adult teams.
- **Done 2026-11-30 (step 5):** roster import on adult teams. The AI import reads the team's kind on the server: on an adult team the prompt and tool also take each player's own email and phone (never a parent's or emergency contact's), the review step lets the coach fix the email, and importing adds it as the player's `self` contact (`addImportedOwnContact`: adds or fills a blank one, never deletes or replaces). The rules are pure in `planImportContacts` (`player-contacts.ts`, tested): an existing player keeps the email they sign in with, and an invalid email, one already on another player or one repeated in the file is left off with a note the coach sees when the import finishes. Youth teams still import players only. The MCP's `import_roster_csv` takes `kind` (default youth): adult teams get `self` contacts named after the player, no region or team number, and a repeated email stays only on its first row, all shown in the dry run.
- **Settings** shows the team kind and a Change link (Phase 3).
- **Done 2026-11-30 (step 4):** coaches pick the kind. Signup is three steps on one form (`user.signup.tsx`: You, Who gets the app?, Team details; nothing is saved until Create account, each step is checked before the next, and a server error reopens the step with the field). New team asks with the same cards. Both go through `createTeam` (`utils/team-create.server.ts`); the cards and labels are `TeamKindPicker`/`TeamDetailsFields` (`components/TeamFields.tsx`), the words `TEAM_KIND_CHOICES`, `ageGroupLabel` and `parseTeamKind` in `team-words.ts`. Youth teams get age group and "League details (optional)" (region, team number); adult teams get **Division, stored in `teams.ageGroup`** (decided 2026-11-30: one column, so a switch keeps it; it shows where the age group did, badges and game cards included). Settings has a Kind of team card: the owner can change it **while the team has no players** (nothing to switch yet, so the cards can say "You can change this in Settings until you add players"); with players it's read only until Phase 3. Adult teams' Settings shows Division and hides region and team number, and saving leaves those as they were. The contacts pages offer only Emergency contact on adult teams, keep a contact's existing relationship, and refuse parent or guardian on the server (`relationshipChoices`/`readRelationship` in `player-contacts.ts`).

**What adult players see**

- The same family app at `/family`, with words for one person: "Your schedule", "Are you going?", "You owe $40". Where the youth app shows "Ava & Leo's family", it shows "Ava".
- An account that is a parent on one team and a player on another sees both. Each card is labelled by its team, and the adult team's cards say "You" where they'd name a kid.
- The invite email and `/join` say "Coach Alex added you to Thursday Old Boys" in place of "added Ava and Leo".

**Rules on adult teams**

- Only a player's `self` contact can link an account (invite, magic link, coach invite, join link), and only a guardian row whose account email is that contact grants access (Decision 3). Parent and emergency contacts never link on an adult team, even if a coach adds one through the contacts pages. Youth teams get the mirror rule: a `self` contact doesn't link.
- Each player's family is the player alone. Players aren't grouped by shared email, so two players with the same email are refused ("Each player needs their own email"). Without that rule, `groupFamilies` would merge two players into one invoice.
- Tasks lose "once per family" (it means nothing there), and job and invoice wording use the player's name.
- Guests work as now: `guestUntil` applies to the player's own access.
- Finances doesn't change. Accounts were always per player.

- **Done 2026-11-30 (step 3):** on adult teams the Families tab and page are **Players** (one row per player, Add player and Edit go to the player's own pages, "Invite 3 players"); the family schedule says "You" where it names a kid (`playerLabel` in `team-words.ts`, `Kid.teamKind` from `getKids`) and "You're on Thursday Old Boys"; To do says "from you"; team chat says "every player and coach"; Settings hides Your family on adult teams (and its actions refuse them). The invite email reads "Alex added you to Thursday Old Boys" and `/join` "Join Thursday Old Boys". `/join` won't link a different signed-in account on an adult team (it would grant nothing): it says to log out and refuses on the server. Still youth words on adult teams, for later sweeps: announcements, Finances and invoices (`{family}`), tasks, jobs pages, guest text, the family panel, pushes.
- **Done 2026-11-30 (words, slice A: what players see):** Messages ("start a group with other players"), New message and the group picker (adult players listed by name under Players, `PickerOption.player`), group and channel member lists, the coach's thread list ("Player" under the name), an emailed reply signed with the player's name, To do's empty state, the calendar line in Settings, the "needs one more player" job push, and the announcement email's team chat line. Invoices and receipts already read right: an adult player is their own family, so `{family}` is their name. Still to do (slice B, coach screens on adult teams): Finances and Invoices, Tasks, Jobs, Announcements, the event page, the Messages index and family panel, staff alerts, notification category labels. The ratchet in `team-words-guard.test.ts` tracks components.
- **Done 2026-11-30 (words, slice B: coach screens):** Messages (index, threads, family panel, team chat panel, channels), the Schedule, the event page and Jobs by player, the game, practice and tournament forms and Notify players, Tasks ("Once per family" isn't offered on adult teams), Finances, expenses, a player's own page, Invoices (Insert buttons say Player and First name; placeholder keys and saved templates unchanged), payment accounts, Announcements, the Overview's to-dos, Settings, Feed, tours and Help, and the server text around them (receipt and payment alerts, families-joined alert, invoice send errors). Pages under a team read the kind with `useTeamWords()` (`hooks/useTeamWords.ts`, from the team layout's loader); server text uses `teamKindById()`. Notification category labels are per person, so they say "families and players". The ratchet now skips team-word lookups (`w.family`). **Done 2026-12-01 (last words):** Contacts (the `self` contact reads Player, adult descriptions), the guest player fields, and Edit family, which now redirects adult teams to Players (loader and action). The feed, group panel and staff invite page say "people on the team" / "the team", which fits both kinds; the Account page and the coach's push prompt name both. The family-side pages were already covered by slice A.

**Words, built once for both kinds**

- **Done 2026-11-30:** `utils/team-words.ts` (`teamWords(kind)`, `teamKindOf`), its tests, the ratchet in `team-words-guard.test.ts` and the voice-guide line. Jobs' "Mia & Leo's family" now comes from it.
- Move UI, push, email and placeholder text onto it, feature by feature. On adult teams, invoice and receipt `{family}` resolve to the player's name.
- Grep-guard it the way `guests-guard.test.ts` does, so new hard-coded "famil" strings in shared components get flagged.
- Add a line to the voice guide in `docs/design-system/README.md`: on adult teams say "players", never "athletes" or "members".

**Data**

- **Done 2026-11-30 (migration 0036):** `teams.kind`, and the access rule. `contactGrantsAccess(kind, relationship)` in `utils/team-access-rules.ts` (pure, tested) says it; `grantsAccess()` (guardian rows) and `linkingContact()` (contacts) in `utils/access-filters.server.ts` say it in SQL. `currentGuardian()` now applies it as well as the guest rule, so every reader already filtering for guests picks it up; `getKids`, `endedGuestTeams`, `teamFamilyCutoffs`, the Families list and RSVP on-the-app marks add it on their joins. Linking (`playersForEmail`, `teamsForEmail`, the magic link's contact name, the invite page's contact name) uses `linkingContact()`. The guard test now asks new readers about the kind too. Checked on a copy of prod by switching a team to adult and back.
  - **Done 2026-12-01 (checked):** recipient lists follow the kind. Announcements, the Players list and `/todo` go through `listFamilies` (`linkingContact()`), invoice and receipt emails through `familyEmails` (`linkingContact()`, emergency contacts left out), so on an adult team only the player's `self` email gets them. `/todo` refuses an email that no longer counts on every request. Payment matching by name now takes only counting contacts and guardian rows that grant access (`grantsAccess()`); a ref code in the note still matches, since it's explicit. **`/pay` is signed by player ids, not by email**, so the Phase 3 decision to refuse an email that lost access can't apply to it as written: an adult player alone has the same pay link their family had. It's read only (invoices, amount due, how to pay). Phase 3 must decide whether switching should change the signature.
  - Unchanged on youth teams, on purpose: an emergency contact's email still links, as it always has.
- `teams.kind`: `youth` | `adult`, not null, default `youth`.
- No new guardian column. A kind-aware filter sits next to `currentGuardian()` in `guests.server.ts` (or a sibling `access-filters.server.ts`): it joins the account's email to the player's contacts and applies Decision 3. Every place that already filters guardians for guests picks it up, and `guests-guard.test.ts` keeps new readers honest. Linking (`playersForEmail` and the contact-email matches in `parent-invites.server.ts` and `magic-link.server.ts`) filters contacts by kind the same way.
- Signup and `createUser` pass the team kind through.

**Touches:**
- signup and `createUser`
- `dashboard.teams.new.tsx`
- `team.roster-new.tsx`, `team.roster.player.edit.tsx`
- `team.families*.tsx`, `team.contacts*.tsx`
- `parent-invites.server.ts`, `magic-link.server.ts`, `family-admin.server.ts`
- `family.server.ts` (`getKids` and friends)
- `ledger.ts` (`groupFamilies` input), `jobs.server.ts`, `tasks.core.ts`
- invoice and receipt email rendering
- the family layout and pages
- `mcp/roster-import.ts`
- team Settings

**Migration:** additive (one defaulted column). Every team in prod reads as youth and no contact is `self`, so nothing changes for anyone today.
**Depends on:** Phase 1 for the signup steps. The adult-team internals don't depend on it. The words helper can land first, behind no UI change.

---

## Phase 3: Changing a team's kind

The owner can switch youth to adult or back from Settings. Nothing is deleted, and the screen says exactly what will change before it does.

**How access is worked out**

Access already follows the kind (Phase 2, Decision 3), so switching is mostly the screen and a few writes: set `teams.kind`, mark the chosen contacts `self`, and revoke pending invites. Because access is read from the contact, a player's existing account starts working the moment its email becomes their `self` contact.

**Youth to adult**

- The switch screen lists every player.
  - Players with a `self` contact are ready.
  - For each of the rest, the coach enters the player's own email or picks one of their contacts with "This is the player's email". The picked contact becomes `self`.
  - If the picked email belongs to a parent who already has an account, the screen warns: "Maria Lopez signs in with this email. After the switch, this team shows them as the player, not as a parent." (Decided 2026-11-30: warn, don't block.)
  - A player can be left without an email. They stay on the roster and just don't get the app.
- Before confirming, the screen says what will happen, with counts: "14 parents will lose access to this team. Their messages stay, read only. 3 players have no email yet."
- On confirm:
  - Parent and guardian contacts stay, shown on each player as "Other contacts". They no longer get invites, invoices or announcements.
  - Pending parent invites are revoked.
  - Direct threads with parents turn read only for the parent, like when a staff member leaves.
  - Parents' guardian rows stay but grant nothing on this team.
  - Two players sharing an email must be fixed before confirming.

**Adult to youth**

- The switch screen offers "Add parents" for each player (optional, and it can be done later from Families).
- On confirm:
  - Players lose access to the team. Their threads go read only for them.
  - Their `self` contacts stay, so switching back restores them.
  - Pending player invites are revoked.
  - Emergency contacts stay emergency contacts (decided 2026-11-30). They never become parents by themselves; the coach adds parents with "Add parents", now or later.
  - Fans stay on the player but get nothing while the team is youth, and start again if it switches back.

**Either direction**

- Ledger, invoices, payment accounts, RSVPs, jobs, tasks, the feed and the schedule don't change. Past invoices keep the names they were sent to, and future ones go to the new contacts.
- A family's `/todo/:token` and `/pay/:token` links are signed by email, so old ones keep showing that email's players. **Decided 2026-11-30:** both check, on every request, that the email still grants access to the team, and refuse when it doesn't. The signature stays as it is; nothing extra is stored.
- Only the owner can switch. Staff see the current kind.

**Touches:** `team.settings.tsx` (new switch flow, perhaps its own route), `messages.server.ts` (`canPost` for threads whose family lost access), `parent-invites.server.ts` (revoking), the `/todo` and `/pay` token checks.
**Migration:** none beyond Phase 2.
**Depends on:** Phase 2.

---

## Phase 4: First run and self-serve joining

A new coach knows what to do next, and players or families can join from one shared link.

**Getting started (team overview)**

- A checklist card on the team overview, until it's done or dismissed:
  - Add players (import a roster or type them)
  - Invite families, or Invite players on adult teams
  - Schedule your first game or practice
  - Add an assistant coach
  - Set up how families pay (optional)
- Each item links to the page and ticks itself from real data, not from clicks. It can be dismissed per team, saved like `toursSeen`.
- Hand off to the existing tours for each page.

**Team join link**

- Today's invites are one per family email per team (one per player on an adult team, where a family is the player alone). This adds one public link per team on top of them.
- One shareable link per team (`/join/team/<joinCode>`), made and reset by staff from Families (Players on adult teams). It is not the URL team code, which every family already sees.
- **It can expire** (decided 2026-11-30): when staff make or reset it they pick "Never", or a date after which it stops working ("This link has expired. Ask your coach for a new one."). Resetting it kills the old link straight away.
- **Every request waits for staff approval** (decided 2026-11-30), on both kinds of team. Nobody is added to the roster, and no account gets access, until a staff member approves. There is no auto-approve setting.
- **Adult team:** a player opens it, enters name and email, and gets a magic link to confirm the email. Once staff approve, they're added to the roster with that email as their `self` contact. This is the usual way an adult team fills up: the captain drops the link in the group chat.
- **Youth team:** a parent opens it, enters their name, email and kids' names, and confirms the email. The request waits for staff, who match each kid to the roster or add them. A youth join link never adds kids by itself, because a stranger could claim a kid.
- Requests show up on Families with a count in the tab, and push staff on the `familiesJoined` kind.
- **Any staff member can approve or decline** (decided 2026-11-30), the same as every other staff action today. Finer per-role permissions (custom ACLs) come in a later release.

**Data:** `teams.joinCode` (unique, rotatable, nullable = off), `teams.joinCodeExpiresAt` (nullable = never), and a `joinRequests` table (team, email, name, kids' names as JSON, status, decidedBy, decidedAt).
**Touches:** `team._index.tsx`, `team.families.tsx`, new `join.team.tsx`, `magic-link.server.ts`, `parent-invites.server.ts` (`linkFamily`), and `notify.ts` wording.
**Migration:** additive.
**Depends on:** Phase 2 (both kinds). The checklist can ship earlier on its own.

---

## Phase 5: Clubs and leagues (outline only)

**5a. CRM app.** A separate repo and Vercel project, with its own Turso database and staff-only sign-in.
- First screens: Leads (from the intake), one lead with notes, status (new, contacted, demo, trial, won, lost) and next step.
- The intake endpoint from Phase 1. When it ships, set `CRM_URL` and `CRM_INTAKE_KEY` on the main app and drain the outbox.
- Later: an optional "Part of a league or club?" field at coach signup, sent as a signal with the coach's consent. That way a club with 8 coaches on BenchTalk shows up as a warm lead.

**5b. Organizations in the app.** Built later, so only the constraint is set now: nothing in Phases 1 to 4 may block adding a nullable `teams.orgId`, and an org admin as a third way to get team access (after owner and `team_members`). Concretely:
- Keep every access check going through `requireTeamAccess` and `getConversationAccess`.
- Keep team creation in one place.
- Don't put org-shaped data on `users`.

---

## Not in this roadmap

- **How adult games are played.** Lineups assume 4 quarters and AYSO-style fair play (`QUARTERS` in `utils/lineup.ts`, the AI prompts). Adult leagues usually play halves with rolling subs. Adult teams get the youth lineup tools as they are until this is planned separately.
- **AYSO-only fields** (region, team number, printed game cards). Youth teams keep them as optional league details, and adult teams hide them. A real league preset system is separate work.
- **Older youth players on the app as well as their parents.** The `self` model allows it later, as a third option on youth teams. It needs safeguarding rules first: no private staff-to-minor direct threads, and parents copied on anything staff send a player.
- **Other sports.** Formats and positions are soccer only.
- **Billing and plans for clubs.** Pricing stays "Free to coach, pay only for AI" until Phase 5 says otherwise.
