# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# AYSO Game Day Project

This project is an AYSO (American Youth Soccer Organization) team management application built with React Router v7, Drizzle ORM, and SQLite/Turso.

Planned work is in `docs/roadmap.md`: onboarding for clubs and leagues, coaches, and families and players, youth and adult teams, and self-serve joining. Its decisions marked **Decide** are still open, so check there before building on one.

## Technology Stack & Architecture

### Core Framework
- **React Router v7** - Full-stack React framework with server-side rendering
- **TypeScript** - Full type safety with auto-generated route types
- **Vite** - Build tool and dev server with HMR
- **Node.js 20+** - Server runtime

### Database Layer
- **Drizzle ORM** - Type-safe database toolkit with schema inference
- **Turso/LibSQL** - Cloud-based SQLite for staging and production
- **SQLite** - Local development fallback
- **Database environments**:
  - **Local**: SQLite at `data/dev.db` (`DATABASE_URL=file:./data/dev.db`), for quick test data. `data/` is ignored by git and Syncthing (`~/Work/.stignore`), and so are `.claude/worktrees/`. `local.db` is a stale copy, no longer tracked; don't use it.
    - Leave `TURSO_URL`/`TURSO_TOKEN` unset locally. When they're set, both the app and drizzle-kit use them instead, so placeholder values crash the app (`URL_INVALID`) and make drizzle-kit write to a file named after the placeholder.
    - Scripts run with `tsx` (e.g. `npm run db:seed`) don't load `.env`. Prefix them with `DATABASE_URL=file:./data/dev.db` or they write to `local.db`.
    - `npm run db:push` currently fails on this schema: drizzle-kit mishandles the partial unique indexes from 0003 ("no such index") and applies nothing. Apply new migration SQL to `data/dev.db` directly with `sqlite3`.
    - Test logins: `jake@dubsado.com` (coach on team 1, below), `coach@example.com`, and parents `maria`/`chen`/`patel`/`rivera` `@example.com`.
    - Commands: `npm run db:generate`, `npm run db:studio`
  - **Production**: Uses `TURSO_PROD_URL` and `TURSO_PROD_TOKEN`
    - Commands: `npm run db:prod:migrate`, `npm run db:prod:studio`
    - No `db:prod:push` by design (use migrations only for production)

### Styling & UI
- **Tailwind CSS v4** - Utility-first CSS framework
- **Design system: `docs/design-system/`** (start with `ABOUT.md`), a local copy of the BenchTalk brand guide: voice, color, type, logo and components. Before picking a color for anything new, read `color-guide.md` ("Choosing a colour"): what a thing is decides its color (action `primary`, status `success`/`warning`/`danger`, type `game` (plum)/`practice` (teal), picture `pitch`, decoration `coral`), otherwise neutral.
- Colors are tokens in `app/app.css` `@theme` (`bg-surface`, `text-muted`, `bg-game text-on-game`, ...), matching `docs/design-system/tokens.json`. Never a hex value or a stock Tailwind color in code; emails take hex from `app/utils/email-colors.ts`. `app/utils/colors.test.ts` enforces both.
- One light theme: royal blue `primary` (#2251C4) for actions and the logo, coral for decoration only. The AYSO-era red and cyan are retired.

### File Uploads & AI
- **UploadThing** - Image and video upload and CDN hosting (smaller copies are made in the browser before upload)
- **OpenAI API** - AI-powered lineup generation and transcription
- **OpenAI** - AI Assistant Coach: lineup suggestions (`api/ai-lineup/route-openai-hybrid.ts`) and voice transcription (Whisper). The Anthropic SDK clients in `api/ai-lineup/` belong to older approaches that are commented out
- **OpenRouter** - Roster import calls Claude through OpenRouter's OpenAI-compatible API (the `openai` package with OpenRouter's base URL), with `OPENROUTER_API_KEY`

## Project Structure

```
app/
├── api/
│   ├── ai-lineup/          # AI lineup generation modules
│   │   ├── route.ts        # Main AI API endpoint
│   │   ├── types.ts        # Shared TypeScript types
│   │   ├── prompt-builder.ts
│   │   ├── validation.ts
│   │   └── data-fetchers.ts
│   └── roster-import/      # AI roster import from a CSV, PDF or photo
├── components/             # Reusable UI components
├── db/
│   ├── schema.ts          # Drizzle ORM schema definitions
│   ├── index.ts           # Database client with Turso/SQLite fallback
│   └── seed.ts            # Database seeding script
├── hooks/                 # Custom React hooks
├── routes/                # Route modules (file-based routing)
├── server/                # Server-side utilities
├── utils/
│   ├── auth.server.ts     # Authentication utilities
│   ├── formations.ts      # Formation definitions
│   ├── position-changes.ts # Position change detection
│   └── image.ts           # Image URL helpers
├── app.css                # Global styles and theme
├── root.tsx               # Root layout component
├── routes.ts              # Route configuration
└── sessions.server.ts     # Session management
docs/design-system/        # BenchTalk brand guide (start with ABOUT.md)
docs/roadmap.md            # Onboarding roadmap: phases and open decisions
drizzle/                   # Migrations and journal
mcp/                       # Roster import and tasks MCP server (see Key Files)
scripts/                   # trees.ts (worktree status), id-migration/, launch-images/
```

## Development Commands

```bash
# Development
npm run dev              # Start dev server (localhost:5173)
npm run build            # Production build
npm run start            # Start production server
npm run typecheck        # TypeScript + route type generation
npm test                 # Unit tests (node --test app/**/*.test.ts), also run on every PR

# Database (Local)
npm run db:generate      # Create migration files (then apply the SQL to data/dev.db with sqlite3; see Migrations below)
npm run db:seed          # Seed formations and positions
npm run db:studio        # Open Drizzle Studio GUI (localhost:4983)

# Database (Production)
npm run db:prod:migrate  # Run migrations on production
npm run db:prod:studio   # Open Drizzle Studio for production
```

## Database Schema

### Ids (UUIDv7) and team codes
- **Every id is a lowercase UUIDv7 string** (`text` primary keys, `$defaultFn(() => newId())`), except `template_formations` and `positions`, which are fixed seed data and keep integer ids (`games.formationId`, `players.preferredPositions` and position numbers stay numbers). Nothing in the app is an incrementing number. Decided 2026-11-26, migration 0020.
- **UUIDv7 text order is creation order**, and the app relies on it: unread is message ids above `lastReadMessageId` (nullable, null = nothing read), read receipts compare ids, the feed pages by post id, payments pay oldest charges first by id, and lists `orderBy(id)`. Compare ids as strings; sort with `compareIds`, take the newest with `maxId`. Never `a.id - b.id`, `Math.max` over ids, `> 0` or `Number.isInteger(id)` checks, or `coalesce(id, 0)` in SQL. Ids are made in the app server, so two rows written milliseconds apart on different instances can sort out of commit order; accepted at this scale.
- **Parse ids from URLs and forms with `parseId`/`parseIds`** (`app/utils/ids.ts`, pure and unit tested); they return null for anything that isn't an id. `Number()` or `parseInt()` on an id compiles and silently gives NaN or a wrong number.
- **URLs name a team by its short code** (`teams.code`: 7 characters from `23456789abcdefghjkmnpqrstuvwxyz`, random, unique), never its id: `/dashboard/team/<code>/…`, `/family/messages/with/<code>/<staffId>`. The route param is `params.teamCode`; loaders turn it into the id with `await teamIdFromCode(params.teamCode)` (`team-access.server.ts`, 404 if unknown) and then check access as before. Build every team link with `teamPath(teamOrCode, "games/…")` (`utils/team-path.ts`), which throws if given a UUID; loaders return the team's `code` wherever a component builds a link, and server-side links (push, email) look the code up. Other ids appear in URLs as full UUIDs.
- Migration 0020 rebuilt all 49 user tables. Its SQL is generated: `node scripts/id-migration/build-sql.ts` rewrites drizzle's output (`scripts/id-migration/0020_generated_by_drizzle.sql`) so every id and reference maps through `_id_map`, keeping the old order. `scripts/id-migration/verify.ts old.db new.db` checks a run; `copy-db.ts` copies a libSQL database to a local file for rehearsing.

### Tables, by feature
1. **users** - Authentication and user profiles
   - Fields: id, email, password (bcrypt hashed), role, teamName, gameFormat, region, timestamps
   - Roles: coach, admin, assistant-coach

2. **teams** - Team information and settings
   - Fields: id, name, coachId, format (7v7/9v9/11v11), ageGroup, season, region, timestamps
   - Relationship: One user (coach) can have many teams
   - `kind`: `youth` (default; kids play, families get the app) or `adult` (each player gets the app through their own `self` contact). Coaches pick it at signup (three steps) and on New team, both through `createTeam` (`utils/team-create.server.ts`); the owner can change it in Settings only while the team has no players (switching one with players is roadmap Phase 3). An adult team's division is stored in `ageGroup` (`ageGroupLabel`). It decides which guardian rows let someone in and which contacts can link an account, worked out on every read: `contactGrantsAccess` in `utils/team-access-rules.ts` (pure, tested), and `grantsAccess()`/`linkingContact()` in `utils/access-filters.server.ts`, which `currentGuardian()` already applies. Words come from `teamWords(kind)` (`utils/team-words.ts`): on a team's pages through `useTeamWords()` (`hooks/useTeamWords.ts`, which reads the team layout's loader), in server text through `teamKindById()` (`team-access.server.ts`). Text that belongs to a person rather than a team (notification categories, Account settings) names both kinds instead, since one person can be on youth and adult teams. On an adult team, Add player and Edit player take the player's own email and phone (`self` contact) and one emergency contact (`AdultPlayerFields`, `utils/player-contacts.ts` and `.server.ts`); no two players on a team share an email, and each adult player is their own family in billing, jobs and tasks. A phone-only contact is stored with an empty email, so email lookups must skip blanks.
   - `archivedAt`/`archivedBy`: a past season, set by the owner from the team's Settings or, for any of their teams without opening each, the Account page's "Your teams" (`setTeamArchived` in `staff-invites.server.ts`). Archived teams are left out wherever teams are listed for picking (the team switcher via the dashboard loader, the `/dashboard` redirect including the last-team cookie, the main grid on All teams, the Account page's fallback team) using `activeTeams()` from `team-access.server.ts` alongside `canAccessTeam`. They still open and work everywhere else (access checks, messages, the family app); All teams lists them under "Archived teams", and a banner inside says it's archived with Unarchive for the owner.

3. **players** - Player profiles with photos and preferred positions
   - Fields: id, teamId, coachId, name, description, profilePicture, profileImageBase (unused), preferredPositions (JSON array), timestamps
   - `profilePicture` is one 320px square JPEG, made in the browser by `ImageUploader` (`makeSquareJpeg`); photos only ever show as squares of 96px or less. Uploads before 2026-11-25 are 150px PNG thumbnails (or one full original).
   - Use `getImageUrl()` helper from `/app/utils/image.ts` for all player images

4. **templateFormations** - Pre-configured formation templates
   - Fields: id, name, format, formation, positions (JSON with x/y coordinates), description, isDefault, createdAt
   - Percentage-based coordinates (x: 0-100, y: 0-100)
   - Traditional soccer numbering (1=GK, 2-11=field positions)

5. **games** - Game scheduling and details
   - Fields: id, teamId, formationId, opponent, gameDate, gameTime, field, homeAway, status, notes, timestamps
   - Status: scheduled, in-progress, completed, cancelled

6. **assignments** - Player position assignments per game/quarter
   - Fields: id, gameId, playerId, positionNumber, positionName, quarter, isSittingOut, timestamps
   - Quarter-based tracking (1-4) for AYSO compliance

7. **positions** - Static reference data for position definitions
   - Fields: id, number, abbreviation, fullName, category, format
   - Categories: goalkeeper, defender, midfielder, forward
   - Format-specific positions (7v7, 9v9, 11v11, or all)

8. **shareLinks** - Public shareable links for game lineups
   - Fields: id, gameId, teamId, shareId (unique), expiresAt, createdBy, createdAt
   - Allows parents/players to view lineups without authentication

9. **sitOuts** - AYSO fair-play tracking
   - Fields: id, gameId, playerId, quarter, reason, createdAt

10. **passwordResets** - Single-use reset links (only a SHA-256 hash of the token is stored, 60-minute expiry)
   - Fields: id, userId, tokenHash, expiresAt, usedAt, createdAt
   - Emails go through Resend (`app/utils/email.server.ts`); without `RESEND_API_KEY`/`EMAIL_FROM` the link is logged and shown on the page in development only

### Families (parent accounts, practices, RSVPs, messaging, push)
11. **guardians** - Links a parent account to a player (userId, playerId, teamId). Being a parent comes only from these rows, never from `users.role` or `team_members`, so parents never get coach access. A coach can also be a parent.
11b. **Team staff roles** - Coach access comes only from owning the team (`teams.coachId`) or an active `team_members` row. `team_members.role` is the staff role: `coach`, `assistant-coach` or `team-manager` (legacy `owner` rows read as coach; an owner with no row is a coach). All three get the same access; the role is a label shown as `StaffBadge` in messages, Settings and Families (`utils/team-roles.ts`, `getTeamStaff`/`setStaffRole`/`removeFromStaff` in `team-access.server.ts`). Only the owner invites staff, with a role: a team's Settings invites to that team only, the Account page (`/dashboard/account`, "Add to team staff") to any of the teams they own at once; both go through `inviteStaff` in `staff-invites.server.ts` and the `StaffInviteForm` component, gives a parent already on the app a role or takes it away (Families), and changes roles. Game cards print the first coach and the first assistant coach (or a second coach); team managers aren't printed.
11c. **Households** - A "family" in invites, threads, notes and announcements is still one email. The Edit family page (`team.families.edit.tsx`, `getHousehold`/`saveHousehold`/`setGuardianRole` in `family-admin.server.ts`) edits every email whose kids match exactly as one household: add or remove parents, one shared Players list, and (owner only) each parent's team role. A parent not on the app gets a coach invite for the role; accepting a coach invite also links them to their kids (`routes/invite.tsx`). The Families list groups the same households into one row with a line per parent (`groupHouseholds`). "Save and invite" saves, then invites every parent without a working invite. The parent invite email (`parentInviteEmail` in `parent-invites.server.ts`) explains BenchTalk, the team and its staff, and how to add it to an iPhone or Android home screen; like other family mail it goes to the coach outside production.
11d. **Families edit their own household** (2026-11-27) - Settings → Your family (`components/FamilyMembers.tsx`, `utils/family-household.server.ts`): a parent adds another parent or guardian of the same kids (name and email; `saveFamily` with the household's kids, then `inviteFamily` with the parent as inviter, so the invite email names them), resends an invite, or removes one (`deleteFamily`). No coach approval, decided 2026-11-27; staff can still do the same on Edit family. A family can't remove themselves, or anyone on the team staff or with a pending staff invite (that would revoke the coach invite). An email already on the team with other kids is refused ("ask your coach").
11e. **Guest players** (2026-11-28) - `players.guestUntil` ("YYYY-MM-DD", the last day, included; null = regular). Set on Add player / Edit player (`GuestFields`), with End guest access now (last day becomes yesterday). Until then the family is like any other, except events after the last day: the family schedule, calendar feed (tournaments cut short), RSVPs and job sign-ups stop there (refused on the server too), and schedule pushes (`notifyFamilies(teamId, payload, dates)`, `askForVolunteers`) reach a guest family only when every date they name fits (`noticeFits`; a whole series goes to regular families only). A family's cutoff per team is null if any kid there is regular, else the latest last day (`cutoffsByTeam`). From the day after, the player is **archived**: their guardian rows stay but grant nothing, because `getKids`, `isParent`, `getParentUserIds*`, the messaging/feed/realtime gates, magic links, invites (`playersForEmail`) and `listFamilies` all filter with `currentPlayer()` / `currentGuardian()` (`utils/guests.server.ts`); the family lands on `/guest-ended`. Coach lists that are "the team on a day" use `onTeamOn(date)` (lineups, game card, event RSVP lists, RSVP counts); the roster shows archived guests under Past guests. **Finances keeps them** (billing, ledger, Venmo matching read guardians unfiltered; `MemberSummary.guest`): guests start unticked in share pickers and Everyone/Match RSVPs skip them; invoices still email them, without the push. A guest family's invite link expires at the end of the last day (`guestInviteExpiry`) and the email says so. Rules: `utils/guests.ts` (pure, unit tested); `guests-guard.test.ts` fails when a new file reads `guardians` until it's reviewed for guests.
12. **parentInvites** - One invite per family email per team (`/join/:code`). Accepting links every player on the team whose contacts use that email, so siblings come together. A parent's first link to a team (`linkFamily`, from an invite, a magic link or a coach invite) sends staff a `familiesJoined` alert with how many households are on the app (push on, email off by default); later kids linked don't.
13. **practices** - One row per practice; a weekly series is rows sharing `seriesId`.
14. **rsvps** - One answer (yes/no/maybe) per player per event, where `eventType` is `game` or `practice`. Nothing is answered by default: `respondedBy` is whoever tapped (a parent, or staff answering for the family). On the family schedule (`FamilyRsvps` in `family._index.tsx`) an event whose kids all have an answer folds to one line with Change, naming who answered when it wasn't the viewer; answering folds it again (with several kids, Change waits for Done). `RsvpButtons` keeps one fetcher per player and event (`rsvpFetcherKey`), so the folded line shows an answer still on its way.
15. **conversations / messages / conversationReads** - A `team` chat per team (all coaches and parents), plus one-to-one `direct` threads: one staff member (`staffUserId`) and one family. Only those two can read a direct thread. Other staff can't, the team owner included, and nothing is shared between staff (no shared inbox). `getConversationAccess` is the single gate; every lookup or insert of a direct thread passes the staff member (`getOrCreateDirectConversation`, `getOrCreateFamilyConversation`). Families start a thread with any staff member from their Messages list (`/family/messages/with/:teamCode/:staffId` makes it on first open). When a staff member leaves, they lose the thread and the parent keeps it read-only (`canPost`). Unread = message ids above `lastReadMessageId` (UUIDv7s sort by time; null = nothing read).
15a. **conversations.familyEmail / needsReply** - The family side of a `direct` thread is a parent account, a family email, or both. Families not on the app get email-only threads (no `parentUserId`), one per staff member who wrote to them; `claimFamilyConversation` hands them all to their account when they prove the email (invite or magic link, via `linkFamily`). An announcement to every family is posted once in the team chat; replies to it (email replies too, matched by headers or a "Re:" subject) go in the public thread under it, while auto-replies and fresh emails stay private. An announcement to some families puts a copy in each one's thread with the sender, so only the sender sees those replies in the tracker. Only the sender sends reminders. Inbound email goes to the thread it answers; otherwise to the staff member it was addressed to, then whoever last wrote to that family, then the owner. Sorting an email from "Emails to sort" files it into the sorter's thread. A coach's top-level message in a direct thread is emailed to the family only when the coach ticks "Send by email" (`EmailToggle`; it starts ticked for families without push, per `familyDelivery` in `messages.server.ts`). Thread replies are never emailed. `needsReply` is set when the family writes and cleared when the thread's staff member replies; only the announcement tracker reads it now ("Reply waiting", with Mark done there). Messages shows unread instead (decided 2026-11-30, "Needs reply" read as a demand): **Mark unread** in any thread header sets `conversationReads.markedUnread` for that person, which counts as unread everywhere (`unreadCounts`) until they open the conversation again (`markConversationRead` clears it). It never moves the read marker, so the others' read receipts stay. `messages.senderId` is null for an email reply from a family with no account (`source = 'email'`, `senderEmail`/`senderName` set).
15b. **messages.parentId / messageReactions** - Tap a message to react (fixed set in `utils/reactions.ts`) or reply. Replies form a one-level thread under the root (`parentId` = root id; replying to a reply re-parents to the root), opened with `?thread=<id>` on the conversation page so pushes can deep-link. Replies notify only people in the thread (root author and repliers) and count as unread only for them; reactions notify the message's author.
15c. **Group chats (`conversations.kind = 'group'`, `name`, `createdBy`; `conversationMembers`)** - Anyone on the team, staff or parent, starts one from New message (the coach Messages index card, `/family/messages/new`): a searchable picker of staff and families (`PeoplePicker.tsx`, `pickerOptions`/`startConversation` in `utils/groups.server.ts`). One family (as staff) or one staff member (as a parent) still opens the private `direct` thread; anything else, or any pick with a name, is a group, and picking the same people again reopens the same unnamed group. Only members can read a group: no other staff, the team owner included, so a parents-only group is invisible to coaches. A member counts only while still on the team (`activeGroupMemberIds`, `conversationReaderIds`, which every push now goes through). A family not on the app is an email-only member row (`userId` null); `claimFamilyConversation` turns it into their account when they join, and they see the history. Groups are never emailed and have no Needs reply. The organizer (`groupManagerId`: the creator while still in it, otherwise the longest-standing member) renames it and adds or removes people; anyone can leave (`handleGroupAction`, `GroupPanel.tsx`). Realtime channel is `dm:<id>`, like direct threads. Pickers and member lists never send a family's email to a parent: families are keyed by an HMAC of the email.
15d. **Channels (`conversations.kind = 'channel'`)** (2026-11-27) - Named, lasting conversations, unlike throwaway group chats. Only staff make them (`/dashboard/team/:teamCode/messages/channels/new`, the # button on Messages) and manage them (`ChannelPanel.tsx`, `channel*` intents in `handleChannelAction`, `utils/channels.server.ts`); rules and labels are pure in `utils/channels.ts` (unit tested). `audience`: `everyone` (all staff and the team's parents, like the team chat), `staff`, `families` (all staff plus families picked in `conversationMembers`, email-only rows for families not on the app, claimed on join like groups) or `private` (only `conversationMembers`, staff included: other staff and the owner can't see it, and the maker is always added). Changing the audience keeps the member rows. `topic` is one line on what it's for; `staffOnlyPosts` lets families react and reply in threads but not start messages (`canPost` vs `canReply` from `getConversationAccess`, both checked in the thread actions); `archivedAt` makes it read only, drops it from lists and unread counts (staff find it under Archived on the Messages index). `channelIdsFor(teamId, userId, side)` lists what someone can read (separate queries, no OR). Lists show a Channels section (team chat, then channels by name) above Direct messages (`ConversationList sections`). Realtime: private channels use `dm:<id>`, the rest `team:<id>:conversation:<id>`, and parents' tokens list each channel they can read. Never emailed, no Needs reply, announcements never land in one; pushes are the `chat` kind, titled `#name · sender`.
15e. **conversationReadMarks (read receipts)** - Telegram style. Your own messages show ✓ once sent and ✓✓ once someone else has read them. Tapping a message shows "Read today at 11:15 AM" in a direct thread (your own messages only), or "Seen by N" with each person and time in a group or the team chat (any message, for everyone in it). `conversationReads` holds each person's latest marker; `markRead` returns whether it moved and logs each move in `conversationReadMarks`, so a message's read time is the first mark at or past it (reads from before the table existed show "Read" with no time). `getReadReceipts` (`utils/read-receipts.server.ts`) sends one summary per conversation and the browser derives each message's readers (`utils/read-receipts.ts`). Only current participants count (direct: its staff member and parent; group: members with an account; team chat: staff and guardians), since old read rows can outlive access. Thread replies show no receipts (opening a conversation marks its replies read too). Loading a thread marks it read, so `MessageThread` doesn't reload on realtime events while the tab is hidden; it catches up when it's visible again. `markConversationRead` publishes a `read` event in direct threads and groups only when the marker moved (never in the team chat, where polling covers it).
16. **pushSubscriptions** - Web Push endpoints, one per browser. Which kinds of push a person gets is per account, in `users.notifyPrefs` (JSON overrides). Categories live in `utils/notify.ts`; `sendPush(userIds, kind, payload)` drops anyone who turned that kind off. `team` (announcements, schedule changes, RSVP reminders) is locked on; `chat`, `replies`, `reactions` and coach-only `dropouts`, `venmo`, `payments`, `paymentsRecorded` and `familiesJoined` can be switched off. A category with `email` (the three staff payment ones and `familiesJoined`) can also come by email, switched separately and stored as `email:<kind>` in the same JSON; `alertStaff` (`utils/staff-alerts.server.ts`) sends both to the team's staff (`getCoachUserIds`). Outside production staff alert emails go only to the staff member who acted, or nowhere.
17. **loginLinks** - Email sign-in links for families (`/user/magic-link`). Keyed by email, not user: any email on a player's contacts (or already linked to a player) can ask for one, and using it creates a parent account if needed and links every player whose contacts list that email. Hashed token, single use, 20 minutes. Opening the link shows a button and only the POST signs in, so mail scanners can't burn it. Needs Resend in production; there's no fallback. The same email has a 6-digit code (`codeHash`, hashed with the email) for the Home Screen app, since links in Mail always open in the browser: `/user/magic-link?step=code`. Five wrong codes burn the link. Either way, parents land on `/family?install=1`, which opens the Add to Home Screen sheet on phones not already in the installed app.

### Announcements and email replies
18. **announcements / announcementRecipients** - An email blast. Each family gets its own email (from the coach's address) plus a copy in the app: one message in the team chat when it goes to every family, otherwise a copy in each family's private thread with the sender (`conversationId`/`messageId` point at it; in the team chat every row shares one message, and "Got it" there is matched to the tapping parent's family); one recipient row per family tracks sent/delivered/opened/bounced/replied/"Got it" (`/ack/:token`, POST-only). `emailMessageId` holds every RFC Message-ID sent to them (announcement and reminders), space-separated.
19. **inboundEmails** - Every email received on the domain, kept whole. Matched to a family by In-Reply-To/References first, then by sender address only if SPF/DKIM/DMARC passed (so a spoofed parent can't post into a thread); the rest wait in "Emails to sort" on the Messages page. Auto-replies never mark a family as replied. Inbound HTML is never rendered.
20. **familyNotes** - Coach-only notes per family email per team. Never loaded by anything a parent can reach.

### Team feed (photos and videos)
21. **posts / postMedia / postLikes / postComments / postUploads** - A photo and video feed per team, ported from disney-social's posting UX (no geotagging). Team staff and parents on the team can post, like and comment; only they can see it. Coaches can delete any post or comment, everyone their own. Comments are flat and carry a browser `clientId` so retries don't duplicate. Files upload the moment they're picked (UploadThing route `feedMedia`, input `{ teamId }`, checked with `feedRole`) and wait in `postUploads` as drafts; "Post" (`POST /api/feed`, `intent: publish`) turns the caller's drafts for that team into one post. Drafts older than a day are swept, files and all. The browser also uploads a 1280px and a 400px JPEG of each file (`utils/media-derivatives.client.ts`; for video, the frame at 3 s is the poster). **Files are public UploadThing URLs** (decided 2026-11-24, not the private-ACL plan): access control is on the pages and APIs, which always check the viewer against the post's own team. Deleting a post deletes its files. Pages and polling page by post id, never `created_at`. Helpers: `utils/feed.server.ts`, `utils/feed.ts` (shared types, `postPath`, `sendPostAction`), `hooks/useTeamFeed.ts`, `components/feed/*`. Realtime: a `changed` event on `team:<teamId>:feed` after posts, likes, comments and deletes (parents' token gets that channel; coaches have `team:<id>:*`). Push: `posts` (new posts, off by default) and `comments` (on your posts).
22. **tasks / taskAssignments** - Things families need to do ("Pay the $85 uniform fee", "Sign the code of conduct"): free text, optional details, link and due date. Any staff role manages them (the Tasks tab). One assignment row per task per player. `assignAll` tasks also cover players added later (rows are backfilled on read by `ensureAssignments`; taking a player off turns the task into a picked-players one). Two checkmarks per row: the family's (`familyDoneAt/By/Via`: `app`, `link`, `coach`, `import`) and the coach's (`confirmedAt/By`). Confirming fills in the family side too (`via = 'coach'`), and taking it back clears that. Families can only undo their own unconfirmed check. `coachConfirms` tasks count as done only once confirmed; otherwise the family's check is enough. `perFamily` tasks fan a check out to siblings: players listed under the same contact email (one hop). `note` is coach-only and never loaded on a family page. The rules live in `utils/tasks.core.ts`, which takes `db` as an argument and uses relative imports so the MCP server can run the same code. Families see them in their To do tab (`/family/todo`, which also checks them off), with a one-line link on `/family` while any are open; families not on the app get `/todo/:token` (no login, POST to check off), a signed per-family-per-team link (HMAC of team and email with `SESSION_SECRET`, nothing stored, so it can't be revoked one at a time). Nothing is sent when a task is made: the Message button on the Tasks page opens the family's thread with their open tasks drafted in the box (`?draft=tasks`, built in the thread loader), for the coach to edit and send. Removing a player deletes their assignments.

22b. **eventJobs / eventJobSignups (jobs on events)** (2026-11-28). Snacks, setting up and taking down the goals, bringing the tent: staff add jobs to a game or practice on its event page (`team.rsvps.tsx`, "Jobs"), each with optional details, when (before / during / after), how many people (`spots`) and who fills it (`mode`: `volunteer`, families take a spot on their schedule; `assigned`, staff put people on). Staff can put a family or a staff member on any job, take anyone off, edit, delete, and **Remind** the people on it or **Ask families to sign up** for open spots, right now (`team` push, like the RSVP nudge; no email, so families not on the app can't be reached). Families see every job and who has it on their schedule cards (`FamilyEventJobs`), take an open volunteer spot ("I'll do it"), and give back their own ("Can't do it", which pushes staff as `dropouts`). A family is a player plus their siblings (shared contact email, one hop, `teamFamilies` in `utils/jobs.server.ts`), named by the kids' first names ("Ava & Leo's family"); a family's spot is stored under one kid, and `takeSpot` inserts in one statement that checks spots left and that no sibling already holds one. Staff see what each family has done and signed up for on **Jobs by family** (`team.jobs.tsx`, staff only, name order, no ranking or turns; cancelled events left out). No templates, automatic reminders or fairness rules yet (decided 2026-11-28). Practice deletes take their jobs along; removing a player drops their signups. Rules and words: `utils/jobs.ts` (pure, unit tested).
22c. **tournaments** (2026-11-28). Several games over one or more days as one event: `tournaments` (name, `startDate`, `endDate` = last day, location, notes families see) and `games.tournamentId` (at most one). Added from the Schedule ("Add tournament", `team.tournaments-new.tsx`); its page (`team.tournaments.edit.tsx`) lists its games with "Add a game" (`games/new?tournament=<id>` starts on it and its first day), edits the details, and deletes it (its games stay, ungrouped). The game form has a Tournament picker when the team has one not over yet; a game must fall on the tournament's days (`checkGameTournament`), and changing the days drops games that no longer fit. Games keep their own times, RSVPs and jobs (check-in is a job on the first game). `ScheduleEvent.tournament` names a game's tournament; the coach Schedule and the family schedule show a tournament row/card above its first day's games, and "Part of …" on each game. **Calendar feed:** a tournament is one all-day event across its days with `TRANSP:TRANSPARENT` (free), listing its games; games are timed `TRANSP:OPAQUE` (busy), set explicitly; a game with no time is all-day and free. Helpers: `utils/tournaments.ts` (pure, form and dates), `tournaments.server.ts`; `utils/ical.ts` takes `endDate` and `busy` and is unit tested.
22d. **Arrival times and family game notes** (2026-11-28). How early families should get to a game or practice. `teams.gameArriveMinutes`/`practiceArriveMinutes` are the team's defaults (null = none, the default; Settings → Arrival times). Each game and practice has its own `arriveMinutes`: **null follows the team default** (so changing the default moves it, including events already scheduled), **0 = no arrival time**, N = N minutes before, whatever the default says. Forms prefill from the stored value, never the resolved one (`ArriveSelect`), so saving an unrelated change never pins an event. `resolveArrive`/`arriveTime` (`utils/arrival.ts`, pure, unit tested) give `ScheduleEvent.arriveMinutes`/`arriveBy`, resolved in `getEvents`/`getTeamEvent`. Shown as "Arrive by" on family cards, "Arrive" on the coach Schedule and event page, in the added/changed/RSVP-reminder pushes, and in the calendar feed as a **second event** (`<type>-<id>-arrive@benchtalk.app`, busy, from arriving to the start; the game or practice event keeps its own time). Changing a team default sends nothing. "Rest of series" on a practice copies its arrival like its time and notes. `games.familyNotes` is what families see on a game (schedule card, calendar); `games.notes` stays the coach's own JSON and never leaves staff pages.
22e. **eventChanges (telling families about a change)** (2026-11-28). Editing a game or practice tells nobody unless staff tick **Notify families about this change** (`NotifyChangeBox`, off by default, so a typo fix stays quiet). Ticked, it pushes (`team` kind) a sentence naming only what changed, old and new (`changeSentence`: "Sat, Dec 5: now 10:00 AM, at Field 4 (was 9:00 AM, at Field 3)."; "Game updated"/"Practice updated" when none of date, time, place or arrival changed), posts the sentence in the team chat from whoever saved it (`postScheduleNotice` in `schedule.server.ts`, with no second chat push, and it doesn't mark the chat read for them) with an event card under it: `messages.eventNotice` holds a snapshot of the event then (`utils/event-notice.ts`, pure and unit tested; built by `noticeFor`), and `EventNoticeCard` shows the old details crossed out next to the new, the whole event crossed out when cancelled, or Back on, and saves an `eventChanges` row per changed event with its details from before (`recordChanges`; a series edit saves one per practice). Families' schedule cards then show a **Changed** badge and each changed detail with the old value crossed out next to the new one highlighted (`changeMarksFor` in `utils/event-changes.server.ts`, comparing the newest notified row with the event now, so a detail changed back isn't marked). Rules: `utils/event-changes.ts` (pure, unit tested). Cancelled events never notify from the edit form. Cancelling or restoring a practice with Notify families ticked does the same: the push, and the staff member's message (not the title) in the team chat with the event card. Practice deletes take their rows along; games are never deleted.
22f. **tournamentFiles** (2026-12-01). Files a coach attaches to a tournament (rules, schedules, maps): `tournament_files` rows, uploaded straight to UploadThing (route `tournamentFile`, input `{ teamId, tournamentId }`, staff of that team only, photos or PDFs) and listed on the tournament page's Files card (`TournamentFiles.tsx`, which reuses `FileRow` from `ExpenseFiles.tsx`). Staff only for now; families don't see them. Delete goes through the tournament page's action (`_action=deleteFile`), and `deleteTournament` removes its file rows before the tournament row (the foreign key needs that), then the stored files. Helpers: `tournaments.server.ts`.
23. **calendarFeeds** - One private calendar link per person (`/cal/<token>.ics`), shown on the coach Account page and family Settings (`CalendarCard`). The token is stored as is (Settings shows the link again) and Reset link replaces it. The feed is every game and practice from 60 days back on every team the person coaches or has kids on, worked out on each fetch, built only through `getEvents` so coach-only game notes never go out. Games have no end time, so they run 60/75/90 minutes by format; cancelled events stay in with `STATUS:CANCELLED` and "Cancelled:" in the title. Links come from `APP_URL`, so on a preview deploy they point at production. Helpers: `utils/calendar-feed.server.ts`, `utils/ical.ts` (pure iCalendar writer).

24. **ledgerItems / ledgerFunds / ledgerTxns / ledgerEntries / ledgerClaims / ledgerShares / ledgerInvoices / ledgerInvoiceLines / ledgerItemEvents (Finances)** - What families and staff owe for ref fees, tournaments, lodging and travel, and what's been paid and passed on (the Finances tab; the code still says money/ledger, the screens say Finances). Personal Venmo and Zelle only (Venmo decided 2026-11-26, Zelle 2026-11-29): families paying by credit card pay Venmo's 3% themselves, so there's no surcharge logic. Any staff role handles money. **Double entry**: every transaction (`ledgerTxns`) has entries (`ledgerEntries`) that add up to exactly zero, in whole cents; nothing is ever edited or deleted, a mistake is undone with a reversal (`reversesId`, unique), and balances are always summed from the entries. Accounts: one per player (their family), per staff member (their own share, or money they fronted, which the team then owes them), per expense (`ledgerItems`, optionally `refundable`, with `refundableCents` for how much of it can come back, like a $400 referee deposit in a $1,100 entry; null means all of it), per fund (`ledgerFunds`: "Team fund" is made on first visit, more like "Savings" can be added, each `visibleToFamilies` by default), and one team cash account (money received, less money passed on). Kinds: `charge` (a share billed for the first time), `adjust` and `settle` (see 24b), `payment`, `cover` (a fund pays someone's charge), `donation`, `transfer`, `expense` (passed on for an item or spent from a fund, from team cash or fronted by staff), `reimburse`, `credit` (refundable items only: money back to families), `refund`, `vendor_refund`, `reversal`. The rules are pure and unit tested in `utils/ledger.ts` and `utils/money.ts`; `utils/ledger.server.ts` is the only writer, and every write goes through `postTxn`, which checks the lines balance, refuses to overdraw team cash or a fund (reversals excepted), and takes a per-form `clientKey` (unique per team) so a double submit posts once. Payments pay off a member's shares oldest first; a family payment spreads over the kids picked (in full, or in proportion when short); anything over stays as credit unless the payer chose to donate it. On the books each kid keeps their own balance, but what a family is asked to pay nets their kids together (see 24b). Families (`/family/finances`) read only the entry rows on their own kids' accounts, the items those point at, and visible funds' balances; a payer's name is shown only to that payer. How they pay is the team's `paymentAccounts` (see 24c): each Venmo account is a Pay button opening `venmo.com/<handle>?txn=pay&amount=…&note=…&audience=private`, each Zelle account the email or phone, amount and memo to copy (`PayOptions.tsx`, on family Finances and `/pay`), with a per-family code in the note (`familyRefCode`, HMAC, nothing stored) instead of kids' names, since a Venmo feed can be public. "I sent a payment" makes a `ledgerClaims` row and pushes staff (`payments` kind); nothing posts until staff confirm it with the amount that arrived. A player with any ledger entries can't be removed (the foreign keys also stop it).
24b. **Expenses, shares and invoices** (decided 2026-11-26). Screen words: **Expense** (a `ledgerItems` row and its total), **Share** (what one family owes toward it), **Paid out** (`expense` kind: money that left the team), **Collected** (payments in), **Refund**. Never say "charge" on screen unless a card or account is actually charged; the `charge` kind is the first time a share is billed. An expense is `shareMode` `split` (`totalCents` divided by weight: 2 = full share, 1 = half; `rounding` `cent` or `dollar`, rounded up) or `fixed` (each person's own amount, like merch). Who shares it is `ledgerShares`, freely editable. **Nothing reaches a family's account until it's invoiced**: "Send invoices" (`sendInvoices` in `utils/billing.server.ts`, one transaction) bills each person the difference between their target and what they've been billed (`shareTargets`/`shareChanges` in `ledger.ts`, so a second send posts nothing), as `charge` (first billing) or `adjust`, then puts every uninvoiced share, cover and refund line on one locked invoice per family (`ledgerInvoices`, `ledgerInvoiceLines` with a snapshot label; each entry on one invoice at most). The first invoice fixes a full share's price (`unitCents`), so people added later pay the same; the difference from the total is evened out by **settling up** at the end (split expenses only): `settleExpense` sets `settledAt` once something has been paid out, and from then on each person's target is their part of the real cost (paid out less refunds received, `expenseCosts`) split exactly by weight (`settleTargets`), compared against what they were billed less refunds given. The next Send posts the differences as `settle` lines, mostly money back. A settled expense keeps tracking its cost, so a payout or refund recorded later settles on the next invoice too; its shares are locked and "Refund families" is off. It can be reopened until a settle line is invoiced (`reopenExpense`). A family is players linked by shared contact emails or parent accounts (`groupFamilies`, union-find); each staff member is their own. Invoices are paid oldest first from what the family has paid in (`invoiceStatuses`). **Refundable on invoices** (2026-11-28): each invoice line that's a share (`charge`/`adjust`, or a correction of one) of a refundable expense shows its proportional part of `refundableCents` ("$42.18 refundable*", rounded toward zero, out of the larger of the total and what the shares add up to; all of it when null; less what Refund families already gave that person, oldest line first; nothing once the expense is settled) with a footnote adding it up and saying it isn't guaranteed, on the email, pay page, family Finances and staff Invoices. Worked out on read (`refundablePart` in `invoice-email.ts`, `invoiceRefunds` in `billing.server.ts`), not stored, so editing the expense updates old invoices. Families see only their own kids' lines, and one amount due: their kids' balances together (a sibling's credit counts toward another's share). Shares already invoiced can't be undone (`reverseTxn` refuses); change who shares the expense instead. `ledgerItemEvents` links an expense to the games it's for (optional; picked on New expense or the expense's Games panel, `saveExpenseGames`): the coach's Schedule shows each game's expenses (`expensesByGame`), a family's schedule shows "Your share of …" from what their kids were invoiced (`familySharesByGame`), and Match RSVPs in the share editor leaves off players whose family said they can't make any of the linked games (`cantGoToExpense`). Practices can be stored there too but nothing links them yet. A payout can note how much of it was a card or service fee (`ledgerTxns.feeCents`, part of the amount and of the expense's real cost); a coach or sponsor can **cover part of the cost** (`contributionLines`, a `donation` with an `itemId`: from money the team owes a staff member, or new money in), which lowers the expense's real cost (`expenseCosts`: paid out less refunds less covered); if the real cost differs from a split expense's total before it's invoiced, its page offers to change the total to match (`matchTotal`). Payment methods include `card` (credit card). **Funds are off for now** (decided 2026-11-27, to keep the books simple: what families owe, what staff fronted, what's due back): no Funds page, no cover from a fund, no donating credit to a fund, no fund balances for families. `ledgerFunds` and the `cover`/`transfer` kinds stay in the schema and ledger code, and old fund lines still read right; prod had no fund activity when they were hidden. **The invoice email** is the team's own (`teams.invoiceEmailSubject`/`invoiceEmailBody`, null = default), edited on the Invoices page with placeholders (`{family}`, `{players}`, `{team}`, `{number}`, `{total}`, `{items}`, `{balance}`, `{pay_link}`, `{coach}`). `utils/invoice-email.ts` (pure, unit tested) renders it for both the send and the live per-family preview: the coach writes words only; the line table, the owes / due-back / paid-up sentence and the pay button are built, and `{pay_link}` is added if left out. The preview's amount due is the family's balance plus share changes not posted yet (`invoicePreview` → `balanceCents`). Send takes the ticked families (`sendInvoices(..., only: familyKeys[])`) and saves the editor's template first. Receipts and invoices are kept with an expense in `ledgerItemFiles` (UploadThing route `expenseFile`, images or PDFs, staff of that team only; public URLs like the feed, listed only on the staff expense page). A family's own Finances page (`finances/player/:id`) shows what's not invoiced yet for their whole family with **Send their invoice** (`sendInvoices(..., only)`: just that family), and their sent invoices with Copy pay link and Email it again (`resendInvoice`). The first invoice sent for an expense, even one family's, fixes its share price for everyone. Sending pushes the family's parents (`team` kind) and emails each invoice to the family's contact emails (not emergency contacts) from the sender's coach address, with a **pay link**: `/pay/<team>-<player ids>-<signature>` (`payToken`, HMAC with `SESSION_SECRET`, nothing stored), a no-sign-in page with their invoices, the amount due and the Venmo button (the note carries open invoice numbers, never kids' names). It's read only; staff mark payments when they arrive. Staff copy the same link from each sent invoice. Family mail goes to the sender outside production (`familyDeliveryAddress`).
24c. **paymentAccounts and ledgerReceivedPayments (Venmo and Zelle emails, matched)** (Venmo 2026-11-27, Zelle and many accounts 2026-11-29). A team has any number of payment accounts, none included (`paymentAccounts`: `provider` `venmo` | `zelle`, `handle` = Venmo username or Zelle email/phone, optional `name`, `removedAt`), added under How families pay on Finances and edited or removed on each account's page (`team.money.account.tsx`, `/finances/accounts/:id`; the old `/finances/venmo` redirects). `teams.venmoHandle`/`venmoEmailToken` are legacy: `scripts/backfill-payment-accounts.ts` copied them into `paymentAccounts` (keeping the token, so existing Gmail filters still work) and nothing reads them now. Neither Venmo (personal) nor Zelle has an API, so the coach's inbox forwards the payment emails to the account's own address, `<provider>-<emailToken>@<sending domain>` (random 12 characters, made on first visit to its page, which walks through the Gmail setup and shows Gmail's forwarding confirmation code, found by the token in the confirmation's To). Venmo: filter from venmo@venmo.com, subject `"paid you"` in quotes, so the coach's own "You paid" emails don't match. Zelle: the bank sends them; built for Wells Fargo (from alerts@notify.wellsfargo.com, subject `"received money with Zelle"`; `ZELLE_BANKS` in `payment-emails.ts`). `receiveEmail` hands every received email to `receivePaymentEmail` (`utils/payment-accounts.server.ts`) first; those never reach families or "Emails to sort". The account comes from the forwarding address (in `to` or the X-Forwarded-To/Delivered-To headers, since a forward keeps the coach's To), else, for a verified Venmo email only, from "Sent to @handle" matching exactly one team's Venmo account. `utils/payment-emails.ts` (pure, unit tested against the real emails' shapes) reads Venmo's payer, amount (subject), note (HTML `transaction-note`; the text part is empty), Transaction ID and date, and a bank's "NAME sent you $X" with Date (MM/DD/YYYY), Confirmation and Memo (only when the sender wrote one) on lines of their own; the bank's "You sent", "added a recipient" and other Zelle alerts aren't money in and are kept without their text. Payments go in `ledgerReceivedPayments` (SQL table still `ledger_venmo_payments`, `venmo_txn_id` = `providerTxnId`; `provider`, `accountId` null on rows from before 0033, which belong to the team's Venmo), unique per team by the provider's id, so a re-forward is ignored. The family is matched by invoice number in the note (the pay link), then the ref code (the family app), then whoever this payer was matched to last time, then a parent or contact (not emergency) whose name has exactly the payer's words in any order (`nameKey`) in exactly one family (`matchedBy = 'name'`; banks give legal names, shown tidied from capitals); otherwise staff pick. `verified` = from venmo@venmo.com, or a known bank's domain, with Resend's DMARC pass for that domain (`dmarcPassed`); unverified ones carry a warning. Nothing posts by itself: Payments to confirm shows each one, and **Record it** posts a `payment` with method `venmo`/`zelle` and clientKey `<provider>:<provider's id>` (one post ever; Undo puts it back to confirm), confirming a family's pending claim for the same amount in the same transaction (those claims are hidden behind the payment's card and left out of the tab badge, `countPaymentsToConfirm`). A hand-recorded payment for the same family and amount within 3 days shows a warning. Removing an account hides it from families; emails to its address are still kept out of "Emails to sort" and dropped. Alerts use the `venmo` notify kind (key kept for saved prefs, labelled Venmo and Zelle). **Receiving needs a full-access `RESEND_API_KEY`**: a sending-only key can't fetch received mail, and until 2026-11-27 every `email.received` webhook failed with a 500 because of it.
24d. **ledgerReceipts (payment receipts)** (2026-11-27). Once a payment is recorded the family can get a receipt email, in the team's own words (`teams.receiptEmailSubject`/`receiptEmailBody`, null = default, edited on the Invoices page; `utils/receipt-email.ts`, pure and unit tested, placeholders `{family}`, `{players}`, `{team}`, `{amount}`, `{method}`, `{date}`, `{details}`, `{balance}`, `{pay_link}`, `{coach}`). Venmo's Record it always sends one; Confirm it arrived and a family's Record a payment have "Email the family a receipt" (ticked by default); any family payment can be sent (again) later from the family's History or Recent activity (`sendReceiptNow`). The family is worked out from the payment's own player lines, emails go to their contact emails from the recorder's coach address (to the recorder outside production), and never include the staff note or who paid. The balance shown is the family's as it stands when it's sent. Each send is a `ledgerReceipts` row (append only). `afterPayment` in `utils/receipts.server.ts` runs after every recorded payment: the receipt if asked for, then a `paymentsRecorded` alert to the rest of the staff; neither can fail the payment. A staff member's own money gets no receipt.

Flow: Resend sends and receives for the whole domain (one MX record on the root). `app/routes/api.email-webhook.ts` takes every `email.*` event (Svix-signed; set `RESEND_WEBHOOK_SECRET`). Helpers: `utils/announcements.server.ts`, `utils/inbound-email.server.ts`, `utils/email-reply.ts` (pure: quote stripping, header parsing, auto-reply detection), `utils/email.server.ts`. Outside production (and on Vercel preview deploys) every family email is redirected to the sending coach unless `EMAIL_DELIVER_TO_FAMILIES=true`. Only `admin` users can set `users.sendingEmail` (their own address on the sending domain, unique per account); everyone else sends from `EMAIL_FROM` with their own display name. Opens show only if open tracking is on for the domain in Resend; leave click tracking off (it rewrites magic links).

Phone app feel (the installed PWA): iOS fills the status bar strip with the root background, so `html` is white and every page paints its own `bg-canvas`; a page whose top is grey rather than a white bar adds `canvas-top` to its wrapper. Anything pinned to the top pads or offsets by `var(--safe-top)`. Full-width containers pad sideways with `px-safe` (1rem, 1.5rem from sm, or the landscape notch inset when bigger), never a plain `px-4 sm:px-6`, and a bar that spans its padded container uses `bleed-x`; the body itself isn't inset, so backgrounds reach both edges in landscape. Touch targets are at least 44px on touch screens: `buttonClass` sizes grow there (`pointer-coarse:`), a small hand-made icon button gets `tap` (an invisible 44px hit area), checkboxes are 22px on touch and sit inside their `<label>`. Text is never lighter than `text-subtle` or smaller than 11px. Borders of things you type into or tick use `border-field` (3:1); `line-strong` is for decorative borders. Checkboxes and radios are drawn in app.css, so `accent-*` does nothing. An already-positioned small control gets `tap-area` instead of `tap`. On iPhone and iPad the root font follows the Text Size setting (Dynamic Type, 17px at the default), so every rem scales: a single-column grid on phones needs `grid-cols-1` (an implicit column grows to its widest content and pushes the page off screen), and button labels wrap instead of overflowing. Page transitions are View Transitions: spread `navMotion("tab" | "push" | "back")` from `utils/nav-motion.ts` onto a `Link`/`NavLink` (or call `setNavMotion` before `navigate`); browser back and the iOS edge swipe deliberately animate nothing. Switching tabs in either layout also shows `TabTransition` (`components/TabTransition.tsx`): while the next tab's page loads, an outline of it turns in over the old page, then the tab View Transition cross-fades it into the real page. It's a fixed layer under the bars, driven only by `useNavigation()`; each layout lists its tabs with a skeleton kind and the page's container classes, so add a tab there too. `PullToRefresh` sits in the family and dashboard layouts (installed app only); mark an area `data-no-pull` where a downward drag means something else. `haptic()` (`utils/haptics.ts`) gives a light tap from a tap handler. The installed app's launch images (what iOS shows while the first page loads) are one PNG per iPhone screen in `public/launch/`, built by `sh scripts/launch-images/build.sh` with headless Chrome and linked from `utils/launch-images.ts`; the two screen lists must match. None of the iOS-only parts can be checked in desktop Chrome: test on a phone, after deleting and re-adding the Home Screen app.

Account menu: the avatar at the top right of both layouts (`AccountMenu.tsx`) opens account settings (`/dashboard/account` or `/family/settings`), the coach/family switch, and Log out. Avatars are `PersonAvatar` (`components/PersonAvatar.tsx`): initials on a gradient seeded by user id, or a photo when given `avatarUrl` (users have no photo column yet). Settings that belong to the person, not a team, live in `components/AccountSettings.tsx` with one action helper, `accountAction` (`utils/account.server.ts`); team Settings keeps only team details and staff.

Tours: `utils/tours.ts` defines them, `components/Tour.tsx` runs them and the Help sheet (the ? in the coach top bar, left of the bell, shown on a team's pages). `TourProvider` sits in `routes/dashboard.tsx` so the ? can live in its top bar; off a team's pages its teamId is null and the ? hides. Steps point at `data-tour="..."` attributes. Finished/dismissed tours are saved per account in `users.toursSeen`; bump a tour's `version` to show it again.

Server helpers: `utils/family.server.ts` (parent access), `parent-invites.server.ts`, `magic-link.server.ts`, `schedule.server.ts` (games and practices as one event list, RSVPs, `notifyFamilies`), `messages.server.ts`, `push.server.ts`. Push is sent inline from actions (awaited) and is a no-op without the VAPID env vars. Realtime goes through Ably (`utils/realtime.server.ts`, `hooks/useConversationRealtime.ts`): after each message or reaction the server publishes a `changed` event on the conversation's channel (`team:<teamId>:conversation:<id>` for the team chat, `dm:<id>` for a direct thread, from `conversationChannel(conversation)`) and open threads reload; typing uses Ably presence. Direct threads stay outside `team:<id>:*`, which every staff member's token covers; each token lists only that person's own `dm:` channels. `/api/realtime/token` gives each person a 1-hour token for only the channels they can read. The account is billed per monthly active user, so it must use `@ably/pubsub-server` and `@ably/pubsub-device`; the old `ably` package is refused. Without `ABLY_API_KEY` pages poll instead. `public/sw.js` handles push only and caches nothing. Each layout (`routes/dashboard.tsx` for coaches, `routes/family.tsx` for families) owns one `usePush` and shares it through `PushContext` (`hooks/usePushContext.ts`, a React context because `team.tsx` doesn't forward outlet context). It drives the header bell (`NotificationsMenu`), the one-time `NotifyPrompt` and the settings page's `NotificationsCard`. `audience` is `coach` for anyone who coaches, family view included, so they also see coach-only kinds. The kind switches show on the settings pages whatever this device's state, since they're account-wide. `public/manifest.webmanifest` makes it installable, which iOS requires for push.

## Authentication System

### Session Management (`app/sessions.server.ts`)
- Cookie-based sessions with `createCookieSessionStorage`
- Session cookie name: `benchtalk_session` (renamed from `ayso_session` when ids became UUIDs, which signed everyone out once; a session whose `userId` isn't a UUID counts as signed out)
- Max age: 1 week
- HttpOnly, Secure in production
- Session data: `userId`, `userEmail`, `userRole`

### Authentication Utilities (`app/utils/auth.server.ts`)
- `hashPassword(password)` - bcrypt password hashing (10 rounds)
- `createUser(email, password, userData)` - User registration with automatic team creation
- `authenticateUser(email, password)` - Email/password validation
- `requireUserId(request)` - Throws redirect if not authenticated
- `getUser(request)` - Fetches current user, optional redirect to `/user/login`

### Route Protection Pattern
Protected routes use the dashboard layout which automatically checks authentication:

```typescript
// app/routes/dashboard.tsx
export async function loader({ request }: Route.LoaderArgs) {
  const user = await getUser(request); // Auto-redirects to /user/login if not authenticated
  return data({ user });
}
```

## Routing System (React Router v7)

### Route Configuration
Routes are defined in `/app/routes.ts` using React Router v7's configuration:

```typescript
// Nested layout pattern
route("dashboard", "routes/dashboard.tsx", [
  route("", "routes/dashboard._index.tsx"),
  route("team/:teamCode", "routes/team.tsx", [
    route("roster", "routes/team.roster.tsx"),
    route("games/:gameId/lineup", "routes/team.games.game.lineup.tsx"),
  ])
])
```

### Route Module Pattern
Every route file exports:
- `loader()` - Server-side data fetching (runs on every request)
- `action()` - Form submissions and mutations (POST/PUT/DELETE)
- `default` component - React component
- `meta()` - Page metadata (optional)

Example:
```typescript
export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await getUser(request);
  const teamId = await teamIdFromCode(params.teamCode); // URLs carry the team's code
  const { team } = await requireTeamAccess(teamId, user.id);
  return data({ team, user });
}

export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const _action = formData.get('_action');
  // Handle different actions based on _action field
  return data({ success: true });
}

export default function Component({ loaderData }: Route.ComponentProps) {
  const { team, user } = loaderData;
  return <div>...</div>;
}
```

### Current Route Structure
```
/ - Homepage
/user/signup - Registration
/user/login - Login
/user/logout - Logout
/user/forgot-password - Request a reset link
/user/reset-password/:token - Choose a new password (signs you in)
/user/magic-link - Families: email me a sign-in link (no password)
/user/magic-link/:token - Confirm and sign in (creates the parent account on first use)
/api/uploadthing - File upload handler
/api/ai-lineup - AI lineup generation
/public/game/:id - Public game view (no auth)
/changelog - What's new, linked from the home page footer. Entries live in `app/utils/changelog.ts`
/dashboard/team/:teamCode/games/:gameId/game-day - Sideline view, full screen outside the dashboard layout
/join/:code - Parent invite: sign up or log in, linked to their kids
/ack/:token - "Got it" from an announcement email (POST to confirm)
/todo/:token - A family's tasks without signing in (POST to check one off)
/pay/:token - A family's invoices and amount due without signing in, with the team's Venmo buttons and Zelle details (read only)
/cal/:file - A person's calendar feed (`<token>.ics`), no sign-in; 404 once reset
/api/email/webhook - Resend events and received email
/api/tours - Save finished/dismissed tours
/api/feed - JSON: feed pages and polling (?team=<id> or ?scope=family), publish and discard uploads
/api/feed/posts/:postId - JSON: like, comment, delete a comment, delete the post
/api/push - JSON: subscribe, unsubscribe, test push
/family - Family app (parents): schedule with RSVPs
  /family/messages - Team chat + private thread with the coaches
  /family/messages/new - New message: a coach (private thread) or several people (group chat)
  /family/messages/with/:teamCode/:staffId - Opens (or starts) the private thread with one staff member
  /family/messages/:conversationId - Thread
  /family/feed - Team photo and video feed (every team the parent has kids on)
  /family/feed/:postId - One post with likes and comments
  /family/settings - Notifications, linked players, name
  /family/todo - To do tab: the family's tasks, check them off
  /family/finances - Finances tab: what the family owes, its invoices and shares, what's paid and anything coming back; Pay with Venmo or Zelle; "I sent a payment"

/dashboard - Protected dashboard layout
  /dashboard - Dashboard overview
  /dashboard/teams - Team list
  /dashboard/teams/new - Create team
  /dashboard/account - The coach's own settings on every team: name, notifications, sending address, log out
  /dashboard/team/:teamCode - Team layout (nested routes)
    /dashboard/team/:teamCode - Team overview
    /dashboard/team/:teamCode/roster - Player roster
    /dashboard/team/:teamCode/roster/new-player - Add player
    /dashboard/team/:teamCode/roster/player/:playerId/edit - Edit player
    /dashboard/team/:teamCode/games - Games list
    /dashboard/team/:teamCode/games/new - Create game
    /dashboard/team/:teamCode/games/:gameId/lineup - Lineup planner ⭐
    /dashboard/team/:teamCode/rotations - Rotation overview
    /dashboard/team/:teamCode/player/remove - Remove player
    /dashboard/team/:teamCode/families - Invite parents, see who has joined
    /dashboard/team/:teamCode/practices/new - One practice or a weekly series
    /dashboard/team/:teamCode/practices/:practiceId/edit - Edit, cancel, delete (one or rest of series)
    /dashboard/team/:teamCode/rsvps/:eventType/:eventId - The event page: its jobs (add, assign, remind) and who's coming; answer for a family; remind non-responders
    /dashboard/team/:teamCode/tournaments/new - Add tournament: name, first and last day, where, notes
    /dashboard/team/:teamCode/tournaments/:tournamentId - One tournament: its games, Files (rules, schedules, maps), Add a game, details, delete
    /dashboard/team/:teamCode/jobs - Jobs by family: what each family and staff member has done and signed up for (staff only)
    /dashboard/team/:teamCode/messages - Team chat and channels, then family threads and group chats; New message starts a private thread or a group
    /dashboard/team/:teamCode/messages/channels/new - New channel: name, what it's for, who's in it (everyone, staff, staff and some families, private), only staff post
    /dashboard/team/:teamCode/messages/:conversationId - Thread (notes, mark done; replies email families not on the app)
    /dashboard/team/:teamCode/announcements - Announcements, in the same workspace as Messages: the list on the left from lg, with the open announcement or the compose form beside it (layout route, like team.messages.tsx)
    /dashboard/team/:teamCode/announcements/new - Compose: audience, ask for nothing / "Got it" / a reply, send a test
    /dashboard/team/:teamCode/announcements/:announcementId - Tracker with filters; ?family=<email> opens the family panel
    /dashboard/team/:teamCode/feed - Team photo and video feed (coach view)
    /dashboard/team/:teamCode/feed/:postId - One post; coaches can delete any post or comment
    /dashboard/team/:teamCode/tasks - Tasks: a card per task and a players x tasks grid by family; tap a mark to confirm; Message drafts a family's open tasks
    /dashboard/team/:teamCode/tasks/new - New task: text, link, due date, per family, coach confirms, everyone or picked players
    /dashboard/team/:teamCode/tasks/:taskId - One task: filters, bulk confirm / take back / remove, coach notes, add players, delete
    /dashboard/team/:teamCode/tasks/:taskId/edit - Edit a task
    /dashboard/team/:teamCode/finances - Finances tab: totals, payments to confirm, charges, funds, people, recent activity; How families pay (the team's Venmo and Zelle accounts, add another)
    /dashboard/team/:teamCode/finances/items/new - New expense: what it's for, refundable, split a total (full or half shares, optionally rounded up to the dollar) or each person's own amount, and who shares it
    /dashboard/team/:teamCode/finances/items/:itemId - One expense: each share, invoiced and paid; who shares it, pay out, cover from a fund, refund received, refund families, edit details
    /dashboard/team/:teamCode/finances/accounts/:accountId - One Venmo or Zelle account: its forwarding address, Gmail setup steps, Gmail's confirmation code, whether it's working; edit or remove it (/finances/venmo redirects here)
    /dashboard/team/:teamCode/finances/invoices - Invoices: what's ready to send (one per family, tick which families get it), the invoice email (edit it, preview it per family), Send, the receipt email (edit it, preview it with the latest payment), and every sent invoice with what's paid
    /dashboard/team/:teamCode/finances/:memberType/:memberId - One player's family (player) or staff member (staff): what each share comes to, history with Undo, record a payment, pay back, donate credit, add to an expense
```

## Key Features & Implementation Patterns

### 1. Lineup Planner (`/app/routes/team.games.game.lineup.tsx`)
The core feature of the app with:
- **Drag-and-drop player assignment**: Drag from roster to field positions
- **Quarter-by-quarter management**: 4 quarters with independent lineups
- **Formation selection**: Choose from templates or create custom
- **Position change indicators**: Visual circles showing position changes between quarters
- **Playing count badges**: Tracks how many quarters each player has played
- **Previous quarter hints**: Faded indicators showing prior positions
- **Absent/injured player tracking**: Modal to mark players unavailable
- **AI Assistant Coach**: Voice and text-based lineup suggestions
- **Public share links**: Generate expiring links for parents/players

**Data Flow:**
```
loader() → Fetch game, players, assignments, formations
action() → Handle assignPlayer, removePlayer, copyQuarter, updateFormation
Component → Drag/drop UI, visual indicators, AI assistant
```

### 2. AI Assistant Coach (`/app/components/AIAssistantCoach.tsx` + `/app/api/ai-lineup/`)
Features:
- Text-based lineup suggestions
- Voice recording and transcription (OpenAI Whisper)
- Context-aware recommendations (player history, preferred positions)
- Fair-play compliance validation
- Multi-quarter lineup generation
- Sequential and hybrid AI strategies

AI Context Includes:
- Player preferred positions
- Position history across games
- Absent/injured players
- Current partial lineups
- AYSO fair-play requirements

### 3. Formation System (`/app/utils/formations.ts`)
Supports 7v7, 9v9, and 11v11 formats:
- **Storage**: Percentage-based coordinates (x: 0-100, y: 0-100)
- **Numbering**: Traditional soccer numbering (1=GK, 2-11=field)
- **Templates**: Pre-configured formations in database (seeded via `npm run db:seed`)
- **Formats**:
  - 11v11: 4-4-2, 4-3-3, 3-5-2, 4-1-4-1, 4-2-3-1, 4-3-2-1, 5-3-2, 3-2-4-1 (default)
  - 9v9: 3-3-2, 3-2-3, 2-4-2
  - 7v7: 2-3-1, 3-2-1, 2-2-2

### 4. Image Upload System
- **Server**: `/app/server/uploadthing.ts` - FileRouter configuration
- **Client**: `/app/components/ImageUploader.tsx` - Upload UI with drag-drop
- **Utilities**: `/app/utils/image.ts` - URL helpers
- **Sizes are made in the browser before upload** (`utils/media-derivatives.client.ts`, shared with the feed, same as disney-social): player photos are one 320px square JPEG (`makeSquareJpeg`); feed photos get a 1280px and a 400px JPEG, and feed videos a poster from their first frame, shown with `preload="none"` so nothing of the video loads until play. Videos themselves are never re-encoded (decided 2026-11-25). UploadThing URLs are random per file, so sizes can't be found by name: store each URL you need.

### 5. Position Change Detection (`/app/utils/position-changes.ts`)
Change types:
- `new_in` - Player coming from bench
- `position_swap` - Player changing positions
- `sitting_out` - Player going to bench
- `new_position` - Player in different position

Visual indicators:
- Color-coded circles on field positions
- Previous quarter ghost positions
- Playing count badges per player

### 6. Public Game Sharing
Flow:
1. Coach generates share link (stored in `shareLinks` table)
2. Unique `shareId` created with expiration time
3. Public route: `/public/game/:id` (no authentication required)
4. Parents/players view lineup without login

## Important Development Patterns

### 1. Server-Only Code
- Files suffixed `.server.ts` are never sent to client
- Auth utilities, database queries stay server-side
- Always use `getUser(request)` for protected routes

### 2. Database Queries
Turn the URL's team code into an id and check access before any query, then filter by that team id. Access comes from owning the team or an active `team_members` row (see 11b), never from `players.coachId`:
```typescript
const user = await getUser(request);
const teamId = await teamIdFromCode(params.teamCode); // 404 if unknown
await requireTeamAccess(teamId, user.id);             // staff only
const playerId = parseId(params.playerId);            // null if not a UUID
const roster = await db.query.players.findMany({
  where: eq(players.teamId, teamId),
});
```
Parent pages check access through `utils/family.server.ts` instead, and lists of families or kids go through the guest filters (see 11e).

Common patterns:
- Use `eq()`, `and()`, `or()` from `drizzle-orm`
- Use `.limit(1)` for single record queries
- Use `db.query.tableName.findFirst()` or `findMany()`

### 3. Form Submission Pattern
Use `_action` field to differentiate multiple actions in one route:

```typescript
// Client-side with useFetcher
const fetcher = useFetcher();
fetcher.submit(
  { _action: "assignPlayer", playerId, positionNumber },
  { method: "post" }
);

// Server-side action
export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const _action = formData.get('_action');

  if (_action === 'assignPlayer') {
    // Handle assignment
  } else if (_action === 'removePlayer') {
    // Handle removal
  }

  return data({ success: true });
}
```

### 4. Type Safety
- Route types auto-generated with `react-router typegen`
- Drizzle infers types from schema: `User`, `Player`, `Game`, etc.
- Import route types: `import type { Route } from "./+types/routename"`
- Always run `npm run typecheck` after route or schema changes

### 5. Data Loading Pattern
```typescript
// Server-side (loader)
const players = await db.query.players.findMany({
  where: eq(players.teamId, teamId),
});
return data({ players });

// Client-side (component)
export default function Component({ loaderData }: Route.ComponentProps) {
  const { players } = loaderData;
  // Use players...
}
```

### 6. Image URL Helpers
Always use `getImageUrl()` helper for player images:
```typescript
import { getImageUrl } from '~/utils/image';

// In component
const imageUrl = getImageUrl(player.profilePicture);
```

### 7. Colors
Use the token utilities from `app/app.css` (`bg-canvas`, `bg-surface`, `text-ink`, `text-muted`, `bg-primary text-on-primary`, `bg-warning-soft text-warning`, ...), chosen by `docs/design-system/color-guide.md`. Event date tiles: `<DateTile kind="game" | "practice" | "other">`. The old `var(--primary)`-style aliases in `:root` still exist for legacy code; don't add new uses.

## Environment Variables

Required:
```bash
DATABASE_URL=file:./data/dev.db       # SQLite local database
SESSION_SECRET=your-secret-key-here   # Required in production
UPLOADTHING_TOKEN=your-token          # For image uploads
```

Optional:
```bash
TURSO_URL=your-turso-url             # Staging database (Turso)
TURSO_TOKEN=your-turso-token         # Staging database auth
TURSO_PROD_URL=your-prod-url         # Production database (Turso)
TURSO_PROD_TOKEN=your-prod-token     # Production database auth
OPENAI_API_KEY=your-key              # AI Assistant Coach: lineups (route-openai-hybrid.ts) and voice transcription
ANTHROPIC_API_KEY=your-key           # Unused by live code: only the old lineup approaches commented out in api/ai-lineup/route.ts
OPENROUTER_API_KEY=your-key          # Roster import (Claude through OpenRouter)
VAPID_PUBLIC_KEY=...                 # Web Push. Generate with `npx web-push generate-vapid-keys`
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:you@example.com
APP_URL=https://your-domain          # Origin used in invite links
RESEND_API_KEY / EMAIL_FROM          # Without them, invites fall back to copyable links. The key must be full access: a sending-only key can't fetch received email
RESEND_WEBHOOK_SECRET=whsec_...      # Signing secret of the Resend webhook pointed at /api/email/webhook
EMAIL_DELIVER_TO_FAMILIES=true       # Outside production only: actually email families instead of the coach
ABLY_API_KEY=...                     # Realtime chat. The key needs Publish, Subscribe and Presence
```

## Testing & Quality Assurance

### Test User Account
For testing authenticated features:
- **Email**: jake@dubsado.com
- **Password**: Testing123

### Unit tests
- `npm test` runs `node --test 'app/**/*.test.ts'` with Node's own type stripping, no installs needed. A GitHub Action (`.github/workflows/test.yml`) runs it on every pull request and on pushes to `preview` and `main`.
- Tests sit next to the pure module they cover, as `app/utils/<module>.test.ts`; the money rules (`money`, `ledger`, `shares`) include randomized invariant checks. Two are guards rather than unit tests: `colors.test.ts` (no hex or stock Tailwind colors in code) and `guests-guard.test.ts` (new readers of `guardians` must be reviewed for guests). Run one file with `node --test app/utils/ledger.test.ts`.
- A tested module must be pure: no `~/` imports, no npm imports, no enums or other non-erasable TypeScript, and it imports its siblings with the `.ts` extension (`allowImportingTsExtensions` is on).
- Everything else is still tested by hand with the test account.

### Checking pages in the browser
1. **Close the tabs you opened** when you're done
2. **Responsive layout testing**: Test mobile (375px), tablet (768px), desktop (1440px) viewports
3. **Layout validation checklist**:
   - Check for text overflow or truncation
   - Verify proper element stacking on mobile
   - Ensure touch targets are min 44x44px
   - Confirm responsive grid layouts adapt correctly
   - Validate navigation menu behavior
   - Test form field layouts and spacing

## Common Issues & Solutions

1. **Route not found**: Check route configuration in `/app/routes.ts` and ensure route file exists
2. **TypeScript errors**: Run `react-router typegen` to generate route types
3. **SSR hydration mismatch**: Check for browser-only code in components (use `useEffect` for client-only code)
4. **Authentication errors**: Ensure `SESSION_SECRET` is set in environment
5. **UploadThing errors**: Ensure `UPLOADTHING_TOKEN` is set in environment
6. **Type errors after route changes**: Run `npm run typecheck` to regenerate types

## Deployment

Vercel (project `benchtalk`, GitHub `wayjake/benchtalk`, region `pdx1` in `vercel.json`). Pushes to `main` deploy production and every other branch gets a preview deploy; both use the production database (see "Vercel config and env vars" below). There's no Docker setup.

### Build Output
```
build/
├── client/    # Static assets
└── server/    # SSR server code
```

## Quick Reference for Common Tasks

### Adding a new route
1. Add route to `/app/routes.ts`
2. Create route file in `/app/routes/`
3. Export `loader()`, `action()`, and `default` component
4. Run `npm run typecheck` to generate types

### Database schema changes
1. Edit `/app/db/schema.ts`
2. Follow "Migrations and production data" below: `npm run db:generate`, apply the SQL to `data/dev.db` with `sqlite3`, then `npm run db:prod:migrate` for additive changes
3. Update seed script if needed (`/app/db/seed.ts`)

### Adding a new formation template
1. Edit `/app/utils/formations.ts` and add the formation at the **end** of its format's set
2. Each quarter's formation is saved in `game.notes` as an index into that set, so inserting or reordering shifts every saved lineup's formation
3. To make it the default, set it in `defaultFormationKeys` (read via `getDefaultFormationIndex()`)

### Creating protected routes
```typescript
export async function loader({ request }: Route.LoaderArgs) {
  const user = await getUser(request); // Auto-redirects if not authenticated
  // ... rest of loader
}
```

### Handling form submissions with multiple actions
```typescript
export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const _action = formData.get('_action');

  switch (_action) {
    case 'create':
      // Handle create
      break;
    case 'update':
      // Handle update
      break;
    case 'delete':
      // Handle delete
      break;
  }

  return data({ success: true });
}
```

## Key Files Reference

| Purpose | File Path |
|---------|-----------|
| Route Config | `/app/routes.ts` |
| Database Schema | `/app/db/schema.ts` |
| Database Client | `/app/db/index.ts` |
| Auth Utils | `/app/utils/auth.server.ts` |
| Session Config | `/app/sessions.server.ts` |
| Formation Data | `/app/utils/formations.ts` |
| Position Changes | `/app/utils/position-changes.ts` |
| Ids and team codes | `/app/utils/ids.ts` (`newId`, `parseId`, `compareIds`, `newTeamCode`), `/app/utils/team-path.ts`, `teamIdFromCode` in `team-access.server.ts` |
| Image Helpers | `/app/utils/image.ts` |
| Main Lineup UI | `/app/routes/team.games.game.lineup.tsx` |
| Game Day (sideline) | `/app/routes/game-day.tsx` |
| Shared UI primitives | `/app/components/ui.tsx` (Page, PageHeader, Card, Badge, buttonClass, ...) |
| Field + quarter tabs | `/app/components/LineupField.tsx` |
| Per-quarter lineup plans | `/app/utils/lineup.ts` (read-only views) and `lineup.server.ts` |
| Family app (parents) | `/app/routes/family*.tsx` |
| Chat thread UI | `/app/components/MessageThread.tsx` |
| Announcements + tracker | `/app/routes/team.announcements*.tsx`, `/app/utils/announcements.server.ts` |
| Email replies (inbound) | `/app/utils/inbound-email.server.ts`, `/app/utils/email-reply.ts` |
| Tours + Help | `/app/utils/tours.ts`, `/app/components/Tour.tsx` |
| Team feed | `/app/utils/feed.server.ts`, `/app/components/feed/*`, `/app/routes/*feed*.tsx` |
| Finances (ledger) | `/app/utils/money.ts` and `ledger.ts` (pure rules, unit tested), `ledger.server.ts` (`postTxn`/`postTxnIn`: every ledger write), `billing.server.ts` (shares and invoices), `ledger-forms.server.ts`, `/app/components/money.tsx`, `/app/routes/team.money*.tsx`, `family.money.tsx` |
| Venmo and Zelle accounts | `/app/utils/payment-accounts.ts` and `payment-emails.ts` (pure, unit tested), `payment-accounts.server.ts` (accounts, receiving the emails, Record it), `/app/components/PayOptions.tsx`, `/app/routes/team.money.account.tsx` |
| Tasks | `/app/utils/tasks.core.ts` (rules, shared with the MCP), `tasks.server.ts` (views, draft, `/todo` token), `tasks.ts`, `/app/components/tasks.tsx`, `FamilyTodo.tsx`, `/app/routes/team.tasks*.tsx`, `todo.tsx` |
| Roster import and tasks MCP | `/mcp/roster-import.ts` (registered in `.mcp.json`, targets prod by default): `list_teams` (shows each team's code and id), `import_roster_csv` (`kind`: youth makes parent contacts, adult the player's own `self` email), `list_tasks`, `create_task`, `set_task_status`; `team_id` takes a team's id or code. Writes default to `dry_run`; test with `--db=file:<copy of dev.db>` |
| AI Assistant | `/app/components/AIAssistantCoach.tsx` |
| AI API Endpoint | `/app/api/ai-lineup/route.ts` |
| Global Styles | `/app/app.css` |
| Root Layout | `/app/root.tsx` |
| Dashboard Layout | `/app/routes/dashboard.tsx` |

## Worktrees for feature work

Do feature development in a git worktree, never in the main checkout, so several Claude Code sessions can work at once without touching each other's files.

- At the start of a feature session, create a worktree on a new branch (`EnterWorktree`, or `git worktree add .claude/worktrees/<name> -b <branch>`). Quick questions, reviews, and one-line fixes the user asks for in place don't need one.
- Right after creating it, say what it's for in one line: `git config branch.<branch>.description "Tasks for families"`. Other sessions see that line in the status below.
- **Worktree status:** `npm run trees` (`scripts/trees.ts`, plain Node, works before `npm install`) lists every tree with its purpose, how far it is from `preview`, uncommitted changes, its dev server port, the migrations it adds, clashing migration numbers and the next free one. It's worked out from git and running processes each time, so there's no list to keep up to date. A SessionStart hook (`.claude/settings.json`) prints the short form (`--brief`) to every session, so read it before picking a port or generating a migration.
- Trees listed "on your other machine" belong to the other computer: Syncthing syncs `.git` (so git knows about them) but not `.claude/worktrees/` (so their folders aren't here). Never `git worktree prune` or remove them from this machine; that breaks them over there.
- A new worktree has no `node_modules`, `.env`, or `data/`. Run `npm install`, and copy `.env` and `data/dev.db` from the main checkout (copy the db, don't symlink it, so two sessions never write the same SQLite file).
- Each worktree runs its own dev server, which overrides the general "don't run `npm run dev`" rule. The user's server runs from the main checkout on 5173. Start the worktree's server in the background on the first free port from 5174 up (the status shows which ports are taken), with `npm run dev -- --port <n> --strictPort`, so every tree keeps its own port. Keep it running for the whole session and tell the user the URL. Cookies are per host, not per port, so a session signed in on 5173 is signed in here too.
- Before `npm run db:generate`, check the next free migration number in the status. drizzle-kit only knows this tree's journal, so if another tree already holds that number, rename the new migration to the next free one (see "Number clashes" below).
- **When a major change is done, ship it to `preview` without waiting for the user to test it.** "Done" means it typechecks and Claude has checked it in the app. Commit on the worktree's branch, then run `npm run trees -- --check` in the worktree. It fetches, then reports whether `preview` moved, whether the merge would conflict (tested in memory, nothing touched), uncommitted changes, migration clashes, and any open `preview` → `main` PR. If `preview` moved, merge `origin/preview` into the branch in the worktree, resolve any conflicts there (never in the main checkout), typecheck, and check again. Once it passes, merge the branch into `preview` in the main checkout (fast-forward or a merge commit, never a force push) and push straight away, before `preview` can move again. Pushing adds this branch to any open `preview` → `main` PR, so finish with the merge command (see "Shipping preview to main"). Then clean up as below. This keeps worktrees and branches from piling up; the user tests on the preview deploy. If the merge conflicts, or the branch needs a migration that isn't additive, stop and ask. Never merge into `main` unless asked.
- Small or unfinished work stays on its branch: commit it and tell the user the branch name.
- **Once the branch is merged and pushed, clean up straight away:**
  1. Stop every background task the session started for it: the worktree's dev server and anything else still running (stop the task, or kill whatever listens on its port).
  2. Remove the worktree with `git worktree remove .claude/worktrees/<name>`. That deletes its files, including its `node_modules`, `.env` and `data/dev.db` copies.
  3. Delete the merged branch with `git branch -d <branch>`, and its remote copy with `git push origin --delete <branch>` if it was pushed.
  4. Only clean up what this session created. Leave other sessions' worktrees and dev servers alone.
  5. If either one refuses (the worktree has uncommitted or untracked changes, or the branch isn't merged), stop and tell the user. Don't use `--force` or `-D`.

### Shipping preview to main

Main goes live through a PR from `preview` to `main`, which the user merges. Before opening it, add a release to the top of `app/utils/changelog.ts` covering everything in `main..preview`, written for coaches and families (what they can do now, not how it was built), and ship that to `preview` first.

**After every push to `preview`, hand the user the merge command for it.** Claude never merges to `main`, but every push to `preview` ends with the command that takes it live:
1. If a `preview` → `main` PR is open, the push just joined it. Otherwise open one, as described above.
2. Make sure the PR's release in `app/utils/changelog.ts` covers everything in `main..preview`, this push included. Push the changelog update to `preview` if it needed one.
3. Check the global merge criteria on the PR's latest commit: CI passes, review comments are answered, and `gh pr view <n> --json mergeable,mergeStateStatus` says it's mergeable.
4. Give the command on its own line, with `!` in front so it runs in the session, and say which checks passed: `! gh pr merge <n> --merge`. If a check fails, say which one and hold the command back.

Merge these PRs with a merge commit, never squash: hand the user `! gh pr merge <n> --merge` (this overrides the global `--squash` default). `preview` is long-lived, and a squash gives `main` a commit `preview` doesn't have, so the next PR conflicts. `git log --first-parent main` shows just the releases. (#4 was squashed; `preview` was reconciled with `git merge -s ours origin/main` after checking `git diff origin/main preview` held only new work.) Feature branches into `preview` can still be squashed.

### After every push, update the local checkout

Any time Claude pushes (a merge to `preview` or `main`, or a feature branch), bring the main checkout up to date straight after. The user's dev server on 5173 runs from it.

1. In the main checkout, run `git fetch origin`, then `git merge --ff-only origin/<branch>` for its current branch. Not `git pull`: sessions share `.git`, so another session's fetch (the SessionStart status runs one) can rewrite `FETCH_HEAD` mid-pull, and the pull fails with "Cannot fast-forward to multiple branches". If that branch is the one just pushed and it can't fast-forward, stop and tell the user. Don't reset or force anything.
2. If the pushed changes touch `package.json`, run `npm install` there. If they add migrations, check they're applied to `data/dev.db` (see below).
3. For worktrees still in use, tell the user if their branches are now behind. Only rebase or merge them when asked.
4. Report the result: the branch, and the old and new commit.

### Migrations and production data

- **Run migrations without asking once a feature is ready**, meaning it typechecks and has been checked in the app. Do these three steps:
  1. Generate the migration with `npm run db:generate -- --name <name>`.
  2. Apply its SQL with `sqlite3` to both the worktree's `data/dev.db` and the main checkout's `data/dev.db`, because `db:push` is broken.
  3. Run `npm run db:prod:migrate`.
- **Number clashes between branches:** two worktrees can each generate the same next number. Drizzle decides what to run on prod by each journal entry's `when` (newer than the last applied `created_at`), not by number or tag, so a migration that's already on prod must keep its `when` and never be regenerated. On a clash, the one not yet on prod moves: rename its SQL and snapshot to the next number and fix `idx`/`tag` in the journal, keeping its SQL and `when`. When merging, keep both journal entries, and afterwards `npm run db:generate` should report no changes (if the two snapshots share a parent, regenerate the later snapshot on top of the earlier one).
- **This only covers additive migrations:** new tables, new nullable or defaulted columns, and new indexes. Anything that drops, renames, or rewrites columns or data needs the user's OK first.
- **Read production data freely when it helps** (for example to check real data before a change). Use `TURSO_PROD_URL`/`TURSO_PROD_TOKEN` from `.env`, either from a throwaway `tsx` script or `npm run db:prod:studio`.
- **Ask before writing anything to production.** Inserts, updates, deletes and backfills all need a yes first, with what will change and how many rows.

### Vercel config and env vars

Claude owns the Vercel side of a feature: `vercel.json` and the project's environment variables. The project is linked in `.vercel/` (`benchtalk`), and the CLI runs with `npx vercel` (it isn't installed globally).

- **When a feature adds an env var**, push it to Vercel as part of finishing the feature. Don't leave it for the user.
  - Use `npx vercel env add <NAME> <environment>` for `production`, `preview`, and `development`, as the var needs.
  - Pipe the value from `.env`, so it never appears in the command line or the chat.
  - Then add it to the env list in this file and to `.env.example`.
- **Keep the three environments consistent.**
  - Run `npx vercel env ls` before shipping, to find vars that are missing from one environment or that the code no longer reads.
  - On Vercel, production and preview both point `TURSO_URL` at the production database (the same one as `TURSO_PROD_URL` in `.env`; checked 2026-11-24). So a preview deploy reads and writes real data. Never give preview a value that would make it send test data there, or send real email or pushes from a test.
- **The CLI needs a login on each machine.** If `npx vercel` stops at a login prompt, ask the user to run `! npx vercel login` rather than waiting on it.
- **Config changes** (`vercel.json`: regions, functions, headers, crons) go in the feature's branch like any other code.
- **Ask first before:**
  - changing or removing a production value that already exists;
  - rotating a key;
  - changing project settings in the dashboard (domains, build settings).
  Adding a missing var doesn't need a yes.
- **Never print secret values.** When reporting, list var names and environments only.

## Git Commit Guidelines

When making commits:
- Do NOT include the Claude Code watermark or "Co-Authored-By: Claude" line
- Write clear, concise commit messages focused on the "why" rather than the "what"
- Use conventional commit style when appropriate (feat:, fix:, docs:, refactor:, etc.)
