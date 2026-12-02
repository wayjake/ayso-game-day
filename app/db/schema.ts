import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { newId, newTeamCode } from '../utils/ids';

// Users table
export const users = sqliteTable('users', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  email: text('email').notNull().unique(),
  password: text('password').notNull(),
  name: text('name'), // Printed on game cards
  role: text('role', { enum: ['coach', 'admin', 'assistant-coach', 'parent'] }).notNull().default('coach'),
  teamName: text('team_name'),
  gameFormat: text('game_format', { enum: ['7v7', '9v9', '11v11'] }),
  region: text('region'),
  // Address announcements and email replies go out from, on the app's sending
  // domain (e.g. jake@benchtalk.app). Falls back to EMAIL_FROM.
  sendingEmail: text('sending_email'),
  toursSeen: text('tours_seen'), // JSON: { [tourId]: version } for tours finished or dismissed
  notifyPrefs: text('notify_prefs'), // JSON: { [kind]: boolean } overrides; see utils/notify.ts
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Password reset links. Only a SHA-256 hash of the token is stored; the
// token itself goes out in the email. Single use, short-lived.
export const passwordResets = sqliteTable('password_resets', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  userId: text('user_id').notNull().references(() => users.id),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: text('expires_at').notNull(),
  usedAt: text('used_at'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Teams table
export const teams = sqliteTable('teams', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  // Short random code that stands for the team in URLs (/dashboard/team/<code>).
  // The id is still what every foreign key uses. See utils/ids.ts.
  code: text('code').notNull().unique().$defaultFn(() => newTeamCode()),
  name: text('name').notNull(),
  coachId: text('coach_id').notNull().references(() => users.id),
  format: text('format', { enum: ['7v7', '9v9', '11v11'] }).notNull(),
  // Youth: kids play and their families get the app. Adult: each player gets
  // the app through their own `self` contact. Decides who a guardian row lets
  // in (utils/access-filters.server.ts) and the words (utils/team-words.ts).
  kind: text('kind', { enum: ['youth', 'adult'] }).notNull().default('youth'),
  ageGroup: text('age_group'), // e.g., U12, U14
  season: text('season'), // e.g., Fall 2024
  region: text('region'),
  teamNumber: text('team_number'), // AYSO team # printed on game cards
  // Legacy: the team's one Venmo account, from before paymentAccounts. Copied
  // there by migration 0033 and no longer read; kept while main still reads it.
  venmoHandle: text('venmo_handle'),
  // The team's own invoice email (placeholders like {family}); null = the default. See utils/invoice-email.ts.
  invoiceEmailSubject: text('invoice_email_subject'),
  invoiceEmailBody: text('invoice_email_body'),
  // The team's own payment receipt email; null = the default. See utils/receipt-email.ts.
  receiptEmailSubject: text('receipt_email_subject'),
  receiptEmailBody: text('receipt_email_body'),
  // How many minutes before the start families should arrive, by default.
  // Null = no arrival time. Events following the default (their own
  // arriveMinutes null) change with it; events with their own value don't.
  gameArriveMinutes: integer('game_arrive_minutes'),
  practiceArriveMinutes: integer('practice_arrive_minutes'),
  // Legacy, like venmoHandle: now paymentAccounts.emailToken.
  venmoEmailToken: text('venmo_email_token').unique(),
  // Archived (a past season): left out of the team switcher, the /dashboard
  // redirect and the main teams list, for everyone on staff. Still opens and
  // works as before; All teams lists it under Archived. Only the owner sets it.
  archivedAt: text('archived_at'),
  archivedBy: text('archived_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Players table
export const players = sqliteTable('players', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  coachId: text('coach_id').references(() => users.id), // Historical record
  name: text('name').notNull(),
  jerseyNumber: integer('jersey_number'), // Player's jersey number
  description: text('description'), // Notes about player (e.g., "Fast, good at defense")
  profilePicture: text('profile_picture'), // Legacy single URL
  profileImageBase: text('profile_image_base'), // Base URL for multi-size images (e.g., "https://utfs.io/f/abc123")
  preferredPositions: text('preferred_positions'), // JSON array of position IDs
  // Guest players: the last day they're with the team ("YYYY-MM-DD", included).
  // Null for a regular player. From the day after, the player is archived and
  // their families lose the team (utils/guests.ts).
  guestUntil: text('guest_until'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Template Formations table
export const templateFormations = sqliteTable('template_formations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(), // e.g., "3-3-2 Balanced"
  format: text('format', { enum: ['7v7', '9v9', '11v11'] }).notNull(),
  formation: text('formation').notNull(), // e.g., "3-3-2", "4-3-3"
  positions: text('positions').notNull(), // JSON array of position objects
  description: text('description'),
  isDefault: integer('is_default', { mode: 'boolean' }).default(false),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Tournaments: several games over one or more days, shown as one all-day
// event (free on calendars) with its games inside it (busy). A game belongs to
// at most one (games.tournamentId).
export const tournaments = sqliteTable('tournaments', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  name: text('name').notNull(),
  startDate: text('start_date').notNull(), // YYYY-MM-DD
  endDate: text('end_date').notNull(), // YYYY-MM-DD, the last day
  location: text('location'),
  notes: text('notes'), // Families see these
  createdBy: text('created_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('tournaments_team_dates_idx').on(t.teamId, t.endDate),
]);

// Files staff attach to a tournament (rules, the schedule, a map). Uploaded
// straight to UploadThing (route tournamentFile), which saves the row.
export const tournamentFiles = sqliteTable('tournament_files', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id),
  fileKey: text('file_key').notNull(),
  url: text('url').notNull(),
  name: text('name').notNull(),
  size: integer('size').notNull().default(0),
  type: text('type').notNull().default(''),
  uploadedBy: text('uploaded_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('tournament_files_tournament_idx').on(t.tournamentId),
  uniqueIndex('tournament_files_key_idx').on(t.fileKey),
]);

// Games table
export const games = sqliteTable('games', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  formationId: integer('formation_id').references(() => templateFormations.id),
  opponent: text('opponent'),
  gameDate: text('game_date').notNull(),
  gameTime: text('game_time'),
  field: text('field'),
  homeAway: text('home_away', { enum: ['home', 'away'] }),
  status: text('status', { enum: ['scheduled', 'in-progress', 'completed', 'cancelled'] }).default('scheduled'),
  notes: text('notes'), // Coach-only JSON (game-notes.ts); never shown to families
  familyNotes: text('family_notes'), // What families see on the game
  // Minutes before kickoff to arrive: null = the team's default, 0 = none
  arriveMinutes: integer('arrive_minutes'),
  tournamentId: text('tournament_id').references(() => tournaments.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Assignments table (Player assignments for each game)
export const assignments = sqliteTable('assignments', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  gameId: text('game_id').notNull().references(() => games.id),
  playerId: text('player_id').notNull().references(() => players.id),
  positionNumber: integer('position_number').notNull(), // Soccer position number (1-11)
  positionName: text('position_name'), // e.g., "GK", "CB", "LW"
  quarter: integer('quarter'), // Which quarter/half they play this position
  isSittingOut: integer('is_sitting_out', { mode: 'boolean' }).default(false),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Position definitions (static reference data)
export const positions = sqliteTable('positions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  number: integer('number').notNull(), // Traditional soccer number
  abbreviation: text('abbreviation').notNull(), // e.g., "GK", "CB", "LW"
  fullName: text('full_name').notNull(), // e.g., "Goalkeeper", "Center Back"
  category: text('category', { enum: ['goalkeeper', 'defender', 'midfielder', 'forward'] }).notNull(),
  format: text('format', { enum: ['7v7', '9v9', '11v11', 'all'] }).notNull().default('all'),
});

// Sit-out tracking for AYSO fair play
export const sitOuts = sqliteTable('sit_outs', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  gameId: text('game_id').notNull().references(() => games.id),
  playerId: text('player_id').notNull().references(() => players.id),
  quarter: integer('quarter').notNull(),
  reason: text('reason'), // e.g., "rotation", "injury", "late arrival"
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Share links for public game viewing
export const shareLinks = sqliteTable('share_links', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  gameId: text('game_id').notNull().references(() => games.id),
  teamId: text('team_id').notNull().references(() => teams.id),
  shareId: text('share_id').notNull().unique(), // unique ID for the share link
  expiresAt: text('expires_at').notNull(), // timestamp when link expires
  createdBy: text('created_by').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Contacts table for player family communications
export const contacts = sqliteTable('contacts', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  playerId: text('player_id').references(() => players.id), // Optional link to player
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  relationship: text('relationship', { enum: ['parent', 'guardian', 'self', 'emergency'] }), // Relationship to player
  isPrimary: integer('is_primary', { mode: 'boolean' }).default(false),
  notes: text('notes'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// OAuth tokens for Gmail integration
export const oauthTokens = sqliteTable('oauth_tokens', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  userId: text('user_id').notNull().references(() => users.id),
  provider: text('provider', { enum: ['gmail'] }).notNull(),
  accessToken: text('access_token').notNull(), // Should be encrypted in production
  refreshToken: text('refresh_token').notNull(), // Should be encrypted in production
  tokenType: text('token_type').default('Bearer'),
  expiresAt: text('expires_at').notNull(),
  scope: text('scope'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Email logs for sent messages
export const emailLogs = sqliteTable('email_logs', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  gameId: text('game_id').references(() => games.id), // Optional association
  sentBy: text('sent_by').notNull().references(() => users.id),
  provider: text('provider', { enum: ['brevo', 'gmail'] }).notNull(),
  providerMessageId: text('provider_message_id'), // External ID from Brevo/Gmail
  subject: text('subject').notNull(),
  recipients: text('recipients').notNull(), // JSON array of emails
  body: text('body'),
  status: text('status', { enum: ['sending', 'sent', 'failed', 'delivered', 'bounced'] }).default('sending'),
  errorMessage: text('error_message'),
  sentAt: text('sent_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  deliveredAt: text('delivered_at'),
});

// Inbox threads for team communications
export const inboxThreads = sqliteTable('inbox_threads', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  gameId: text('game_id').references(() => games.id),
  subject: text('subject').notNull(),
  participants: text('participants').notNull(), // JSON array of email addresses
  lastMessageAt: text('last_message_at').notNull(),
  lastMessagePreview: text('last_message_preview'),
  isRead: integer('is_read', { mode: 'boolean' }).default(false),
  messageCount: integer('message_count').default(1),
  gmailThreadId: text('gmail_thread_id'), // For Gmail API integration
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Inbox messages within threads
export const inboxMessages = sqliteTable('inbox_messages', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  threadId: text('thread_id').notNull().references(() => inboxThreads.id),
  provider: text('provider', { enum: ['brevo', 'gmail'] }).notNull(),
  providerMessageId: text('provider_message_id').unique(),
  gmailMessageId: text('gmail_message_id'), // Gmail specific
  direction: text('direction', { enum: ['inbound', 'outbound'] }).notNull(),
  fromEmail: text('from_email').notNull(),
  fromName: text('from_name'),
  toEmails: text('to_emails').notNull(), // JSON array
  subject: text('subject').notNull(),
  body: text('body'),
  bodyHtml: text('body_html'),
  attachments: text('attachments'), // JSON array of attachment metadata
  receivedAt: text('received_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Thread notes for internal coach collaboration
export const threadNotes = sqliteTable('thread_notes', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  threadId: text('thread_id').notNull().references(() => inboxThreads.id),
  userId: text('user_id').notNull().references(() => users.id),
  note: text('note').notNull(),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Team members for multi-coach teams
export const teamMembers = sqliteTable('team_members', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  userId: text('user_id').notNull().references(() => users.id),
  // Staff role (utils/team-roles.ts); all give the same coach access. 'owner' rows
  // are a legacy backfill of each team's creator and read as 'coach'. The owner
  // may have no row at all, in which case they're a coach.
  role: text('role', { enum: ['owner', 'coach', 'assistant-coach', 'team-manager'] }).notNull(),
  invitedBy: text('invited_by').references(() => users.id),
  invitedAt: text('invited_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  joinedAt: text('joined_at'),
  status: text('status', { enum: ['active', 'removed'] }).notNull().default('active'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Team invites for sharing team access
export const teamInvites = sqliteTable('team_invites', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  email: text('email'),
  shareCode: text('share_code').unique(),
  role: text('role', { enum: ['coach', 'assistant-coach', 'team-manager'] }).notNull(), // Staff role given on accept
  invitedBy: text('invited_by').notNull().references(() => users.id),
  expiresAt: text('expires_at').notNull(),
  status: text('status', { enum: ['pending', 'accepted', 'revoked'] }).notNull().default('pending'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// ---------------------------------------------------------------------------
// Families: parent accounts, practices, RSVPs, messaging and push

// Links a parent account to a player. Being a parent comes from having rows
// here, never from users.role or team_members (which would grant coach access).
// One user can coach some teams and be a parent on others.
export const guardians = sqliteTable('guardians', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  userId: text('user_id').notNull().references(() => users.id),
  playerId: text('player_id').notNull().references(() => players.id),
  teamId: text('team_id').notNull().references(() => teams.id), // Denormalized from players for team-wide queries
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex('guardians_user_player_idx').on(t.userId, t.playerId),
  index('guardians_team_idx').on(t.teamId),
]);

// One invite per family email per team. Accepting links the account to every
// player on the team that has a contact with this email (siblings included).
export const parentInvites = sqliteTable('parent_invites', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  email: text('email').notNull(), // Lowercased
  shareCode: text('share_code').notNull().unique(),
  invitedBy: text('invited_by').notNull().references(() => users.id),
  expiresAt: text('expires_at').notNull(),
  status: text('status', { enum: ['pending', 'accepted', 'revoked'] }).notNull().default('pending'),
  acceptedBy: text('accepted_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Email sign-in links for families. Keyed by email rather than user, since
// using the link creates the parent's account if there isn't one yet. Only a
// SHA-256 hash of the token is stored. Single use, short-lived.
export const loginLinks = sqliteTable('login_links', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  email: text('email').notNull(), // Lowercased
  tokenHash: text('token_hash').notNull().unique(),
  // The 6-digit code in the same email, for typing into the installed app (links open in Safari instead)
  codeHash: text('code_hash'),
  codeAttempts: integer('code_attempts').notNull().default(0),
  expiresAt: text('expires_at').notNull(),
  usedAt: text('used_at'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index('login_links_email_idx').on(t.email)]);

// A person's private calendar feed (/cal/<token>.ics): every game and practice
// on the teams they coach or have kids on, worked out on each fetch. The token
// is stored as is, not hashed, because Settings shows the link again whenever
// they want to add it on another device. Resetting replaces it.
export const calendarFeeds = sqliteTable('calendar_feeds', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  userId: text('user_id').notNull().unique().references(() => users.id),
  token: text('token').notNull().unique(),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Practices. A weekly series is just rows sharing a seriesId, so any single
// date can be moved or cancelled without touching the rest.
export const practices = sqliteTable('practices', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  seriesId: text('series_id'),
  practiceDate: text('practice_date').notNull(), // YYYY-MM-DD, like games.gameDate
  startTime: text('start_time'), // HH:MM, 24h
  endTime: text('end_time'),
  location: text('location'),
  notes: text('notes'),
  // Minutes before the start to arrive: null = the team's default, 0 = none
  arriveMinutes: integer('arrive_minutes'),
  status: text('status', { enum: ['scheduled', 'cancelled'] }).notNull().default('scheduled'),
  createdBy: text('created_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('practices_team_date_idx').on(t.teamId, t.practiceDate),
]);

// A change to a game or practice that staff told families about ("Notify
// families" on the edit form). Holds the details from before, so families'
// cards can cross them out next to the new ones (utils/event-changes.ts).
export const eventChanges = sqliteTable('event_changes', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  eventType: text('event_type', { enum: ['game', 'practice'] }).notNull(),
  eventId: text('event_id').notNull(),
  before: text('before').notNull(), // JSON EventSnapshot
  createdBy: text('created_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('event_changes_event_idx').on(t.teamId, t.eventType, t.eventId),
]);

export type EventChange = typeof eventChanges.$inferSelect;

// Whether a player is coming to a game or practice. Set by a parent, or by a
// coach on their behalf. One row per player per event.
export const rsvps = sqliteTable('rsvps', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  playerId: text('player_id').notNull().references(() => players.id),
  eventType: text('event_type', { enum: ['game', 'practice'] }).notNull(),
  eventId: text('event_id').notNull(),
  status: text('status', { enum: ['yes', 'no', 'maybe'] }).notNull(),
  note: text('note'),
  respondedBy: text('responded_by').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex('rsvps_event_player_idx').on(t.eventType, t.eventId, t.playerId),
  index('rsvps_team_idx').on(t.teamId),
]);

// A team chat (every coach and parent on the team), a private thread between
// one family and one staff member, a group chat (only its members), or a
// channel: a named, lasting conversation that staff make and manage.
export const conversations = sqliteTable('conversations', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  kind: text('kind', { enum: ['team', 'direct', 'group', 'channel'] }).notNull(),
  // Groups: an optional name (otherwise titled by its members) and who started
  // it. Anyone on the team can start one; members are in conversationMembers.
  // Channels: always named.
  name: text('name'),
  createdBy: text('created_by').references(() => users.id),
  // Channels only. Who reads it: 'everyone' (all staff and families, like the
  // team chat), 'staff', 'families' (all staff plus the families picked in
  // conversationMembers) or 'private' (only the people in conversationMembers,
  // staff included: other staff and the owner can't see it).
  audience: text('audience', { enum: ['everyone', 'staff', 'families', 'private'] }),
  topic: text('topic'), // Channels: one line on what it's for
  // Channels: families can react and reply in threads but not post
  staffOnlyPosts: integer('staff_only_posts', { mode: 'boolean' }).notNull().default(false),
  // Channels: archived ones are read only and drop out of the lists
  archivedAt: text('archived_at'),
  archivedBy: text('archived_by').references(() => users.id),
  // A 'direct' thread is one-to-one: one staff member (staffUserId) and one
  // family. Only those two can read it; other staff can't. The family side is a
  // parent account, a family email, or both. A family that isn't on the app yet
  // has only familyEmail; the thread moves to their account when they join with
  // a proven email (invite or magic link).
  staffUserId: text('staff_user_id').references(() => users.id),
  parentUserId: text('parent_user_id').references(() => users.id),
  familyEmail: text('family_email'), // Lowercased
  // The family wrote last and the staff member hasn't replied or marked it done
  needsReply: integer('needs_reply', { mode: 'boolean' }).notNull().default(false),
  lastMessageAt: text('last_message_at'),
  lastMessagePreview: text('last_message_preview'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex('conversations_team_chat_idx').on(t.teamId).where(sql`kind = 'team'`),
  uniqueIndex('conversations_direct_staff_idx').on(t.teamId, t.staffUserId, t.parentUserId).where(sql`kind = 'direct'`),
  uniqueIndex('conversations_family_email_staff_idx').on(t.teamId, t.staffUserId, t.familyEmail).where(sql`kind = 'direct' and family_email is not null`),
  index('conversations_channel_idx').on(t.teamId).where(sql`kind = 'channel'`),
]);

export const messages = sqliteTable('messages', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  conversationId: text('conversation_id').notNull().references(() => conversations.id),
  // Null for a reply that came in by email from a family with no account
  senderId: text('sender_id').references(() => users.id),
  senderEmail: text('sender_email'), // Email replies: who it came from
  senderName: text('sender_name'),
  source: text('source', { enum: ['app', 'email'] }).notNull().default('app'),
  body: text('body').notNull(), // For email replies, the new text with quoted history trimmed
  announcementId: text('announcement_id'), // Set on the copy of an announcement in a family's thread
  inboundEmailId: text('inbound_email_id'), // Email replies: the full message
  // A coach's message that was also emailed to the family
  emailedTo: text('emailed_to'),
  resendEmailId: text('resend_email_id'),
  emailMessageId: text('email_message_id'), // RFC Message-ID, so replies to it can be matched
  // Set on a reply: the thread's root message. Threads are one level deep, so
  // a reply to a reply points at the same root.
  parentId: text('parent_id'),
  // The sender deleted it (direct threads only). The row stays, with an empty
  // body, so replies under it, reactions' and announcements' references and
  // email reply matching (emailMessageId) still work.
  deletedAt: text('deleted_at'),
  // A schedule notice in the team chat: the event as it was then, shown as a
  // card (utils/event-notice.ts). Null on every other message.
  eventNotice: text('event_notice'),
  taskNotice: text('task_notice'), // A task reminder's card: the tasks it listed (utils/task-notice.ts)
  // The browser's id for this send. A retried send (the first request may have landed) gets the row back, not a second one.
  clientId: text('client_id'),
  // A coach's email that didn't go out, and why. Null once it's sent (or when none was asked for). Retry email clears it.
  emailError: text('email_error'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('messages_conversation_idx').on(t.conversationId, t.id),
  index('messages_parent_idx').on(t.parentId, t.id),
  index('messages_resend_email_idx').on(t.resendEmailId),
  index('messages_email_message_idx').on(t.emailMessageId),
  uniqueIndex('messages_client_idx').on(t.conversationId, t.clientId),
]);

// Who is in a group chat, or in a channel for picked families or a private
// one. Only members can read a group or a private channel, whoever owns the
// team (every staff member reads a 'families' channel). A
// member is an account (staff or parent), or a family email for a family not
// on the app yet: they see the group once they join (claimFamilyConversation
// fills in userId). Being a member counts only while that person is still on
// the team (staff, or a guardian there).
export const conversationMembers = sqliteTable('conversation_members', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  conversationId: text('conversation_id').notNull().references(() => conversations.id),
  userId: text('user_id').references(() => users.id),
  familyEmail: text('family_email'), // Lowercased. Set for families, picked by email or not
  addedBy: text('added_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex('conversation_members_user_idx').on(t.conversationId, t.userId).where(sql`user_id is not null`),
  uniqueIndex('conversation_members_email_idx').on(t.conversationId, t.familyEmail).where(sql`user_id is null`),
  index('conversation_members_user_lookup_idx').on(t.userId),
  index('conversation_members_email_lookup_idx').on(t.familyEmail),
]);

// One emoji reaction per person per message per emoji, from a fixed set (utils/reactions.ts).
export const messageReactions = sqliteTable('message_reactions', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  messageId: text('message_id').notNull().references(() => messages.id),
  userId: text('user_id').notNull().references(() => users.id),
  emoji: text('emoji').notNull(),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex('message_reactions_unique_idx').on(t.messageId, t.userId, t.emoji),
]);

// Read position per person per conversation. Message ids (UUIDv7) sort by time,
// so "unread" is any message with a higher id than lastReadMessageId.
export const conversationReads = sqliteTable('conversation_reads', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  conversationId: text('conversation_id').notNull().references(() => conversations.id),
  userId: text('user_id').notNull().references(() => users.id),
  lastReadMessageId: text('last_read_message_id'), // Null: nothing read yet,
  // "Mark unread": the conversation shows as unread for this person until they
  // open it again. Separate from the marker, so others' read receipts stay put.
  markedUnread: integer('marked_unread', { mode: 'boolean' }).notNull().default(false),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex('conversation_reads_idx').on(t.conversationId, t.userId),
]);

// Every time someone's read marker moves forward: they had read everything up
// to upToMessageId at readAt. The first mark at or past a message is when they
// read it (read receipts). conversationReads keeps only the latest marker.
export const conversationReadMarks = sqliteTable('conversation_read_marks', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  conversationId: text('conversation_id').notNull().references(() => conversations.id),
  userId: text('user_id').notNull().references(() => users.id),
  upToMessageId: text('up_to_message_id').notNull(),
  readAt: text('read_at').notNull(), // ISO
}, (t) => [
  index('conversation_read_marks_idx').on(t.conversationId, t.userId, t.upToMessageId),
]);

// An email blast from a coach to families. Each family gets its own email
// (so replies and opens can be tracked per family) and a copy in their
// private thread with the coaches.
export const announcements = sqliteTable('announcements', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  sentBy: text('sent_by').notNull().references(() => users.id),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  ask: text('ask', { enum: ['none', 'ack', 'reply'] }).notNull().default('none'),
  fromEmail: text('from_email').notNull(), // The address it went out from
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index('announcements_team_idx').on(t.teamId)]);

// One row per family per announcement, tracking what happened to their email.
export const announcementRecipients = sqliteTable('announcement_recipients', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  announcementId: text('announcement_id').notNull().references(() => announcements.id),
  teamId: text('team_id').notNull().references(() => teams.id),
  familyEmail: text('family_email').notNull(), // Lowercased
  familyLabel: text('family_label').notNull(), // "Garcia (Mia, Leo)" when sent
  sentToEmail: text('sent_to_email').notNull(), // Differs from familyEmail only when dev redirect is on
  parentUserId: text('parent_user_id').references(() => users.id), // On the app when sent
  conversationId: text('conversation_id').references(() => conversations.id),
  messageId: text('message_id').references(() => messages.id), // The copy in their thread
  ackToken: text('ack_token').notNull().unique(),
  status: text('status', { enum: ['pending', 'sent', 'failed'] }).notNull().default('pending'),
  error: text('error'),
  resendEmailId: text('resend_email_id'),
  emailMessageId: text('email_message_id'),
  sentAt: text('sent_at'),
  deliveredAt: text('delivered_at'),
  openedAt: text('opened_at'),
  bouncedAt: text('bounced_at'),
  bounceReason: text('bounce_reason'),
  complainedAt: text('complained_at'),
  repliedAt: text('replied_at'),
  acknowledgedAt: text('acknowledged_at'),
  // Who tapped "Got it" first, and where: in the app (a parent account) or the
  // email's link (an account only when they were signed in as one of the family)
  acknowledgedBy: text('acknowledged_by').references(() => users.id),
  acknowledgedVia: text('acknowledged_via', { enum: ['app', 'email'] }),
  remindedAt: text('reminded_at'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex('announcement_recipients_family_idx').on(t.announcementId, t.familyEmail),
  index('announcement_recipients_resend_idx').on(t.resendEmailId),
  index('announcement_recipients_message_idx').on(t.emailMessageId),
  index('announcement_recipients_team_email_idx').on(t.teamId, t.familyEmail),
]);

// Coach-only notes about a family. Never loaded by anything a parent can reach.
export const familyNotes = sqliteTable('family_notes', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  familyEmail: text('family_email').notNull(), // Lowercased
  authorId: text('author_id').notNull().references(() => users.id),
  body: text('body').notNull(),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index('family_notes_family_idx').on(t.teamId, t.familyEmail)]);

// Every email received on the app's domain, kept whole so it can be re-matched.
export const inboundEmails = sqliteTable('inbound_emails', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  resendEmailId: text('resend_email_id').notNull().unique(),
  fromEmail: text('from_email').notNull(), // Lowercased
  fromName: text('from_name'),
  toEmails: text('to_emails').notNull(), // JSON array
  subject: text('subject'),
  text: text('text'), // Plain text only; inbound HTML is never rendered
  emailMessageId: text('email_message_id'),
  inReplyTo: text('in_reply_to'),
  references: text('references'),
  authPassed: integer('auth_passed', { mode: 'boolean' }),
  isAutoReply: integer('is_auto_reply', { mode: 'boolean' }).notNull().default(false),
  // matched: in a family thread. unmatched: needs a coach to assign it. dismissed: ignored.
  status: text('status', { enum: ['matched', 'unmatched', 'dismissed'] }).notNull().default('unmatched'),
  matchedBy: text('matched_by'), // headers | sender | coach | venmo | zelle | gmail-forwarding
  teamId: text('team_id').references(() => teams.id),
  ownerUserId: text('owner_user_id').references(() => users.id), // Coach whose address it was sent to
  conversationId: text('conversation_id').references(() => conversations.id),
  recipientId: text('recipient_id').references(() => announcementRecipients.id),
  receivedAt: text('received_at').notNull(),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('inbound_emails_status_idx').on(t.status),
  index('inbound_emails_owner_idx').on(t.ownerUserId),
]);

// Web Push subscriptions, one per browser/device a person turned notifications on in.
export const pushSubscriptions = sqliteTable('push_subscriptions', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  userId: text('user_id').notNull().references(() => users.id),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  userAgent: text('user_agent'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('push_subscriptions_user_idx').on(t.userId),
]);

// ---------------------------------------------------------------------------
// Team feed: photo and video posts that only the team's coaches and parents see.
// Files go to UploadThing and are public URLs (decided 2026-11-24); the pages
// and APIs are what check team access. See utils/feed.server.ts.

// A file uploaded from the composer before "Post" is tapped. Publishing moves
// it into post_media; drafts older than a day are swept, files and all.
export const postUploads = sqliteTable('post_uploads', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  fileKey: text('file_key').notNull().unique(),
  userId: text('user_id').notNull().references(() => users.id),
  teamId: text('team_id').notNull().references(() => teams.id),
  type: text('type', { enum: ['image', 'video'] }).notNull(),
  url: text('url').notNull(),
  name: text('name'),
  size: integer('size'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('post_uploads_user_idx').on(t.userId),
]);

export const posts = sqliteTable('posts', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  authorId: text('author_id').notNull().references(() => users.id),
  caption: text('caption'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('posts_team_idx').on(t.teamId, t.id),
]);

// One row per file in a post, in carousel order. display/thumb are the smaller
// JPEG copies the browser made (1280px and 400px); null when that failed.
export const postMedia = sqliteTable('post_media', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  postId: text('post_id').notNull().references(() => posts.id),
  position: integer('position').notNull().default(0),
  type: text('type', { enum: ['image', 'video'] }).notNull(),
  url: text('url').notNull(),
  fileKey: text('file_key').notNull().unique(),
  displayUrl: text('display_url'),
  displayKey: text('display_key'),
  thumbUrl: text('thumb_url'),
  thumbKey: text('thumb_key'),
  width: integer('width'),
  height: integer('height'),
}, (t) => [
  index('post_media_post_idx').on(t.postId, t.position),
]);

export const postLikes = sqliteTable('post_likes', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  postId: text('post_id').notNull().references(() => posts.id),
  userId: text('user_id').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex('post_likes_unique_idx').on(t.postId, t.userId),
]);

// Flat comments. clientId comes from the browser, so a retried send can't
// post the same comment twice and the optimistic copy can be matched up.
export const postComments = sqliteTable('post_comments', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  postId: text('post_id').notNull().references(() => posts.id),
  userId: text('user_id').notNull().references(() => users.id),
  clientId: text('client_id').notNull().unique(),
  body: text('body').notNull(),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('post_comments_post_idx').on(t.postId, t.id),
]);

// ---------------------------------------------------------------------------
// Tasks: things families need to do ("Pay the uniform fee", "Sign the code of
// conduct"). Rules live in utils/tasks.core.ts, shared with the MCP server.

export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  title: text('title').notNull(),
  details: text('details'),
  link: text('link'), // e.g. a payment page or the form to sign
  dueDate: text('due_date'), // YYYY-MM-DD
  // Every player on the team, including ones added later (backfilled on read)
  assignAll: integer('assign_all', { mode: 'boolean' }).notNull().default(true),
  // One per family: checking it for one sibling checks it for every sibling
  perFamily: integer('per_family', { mode: 'boolean' }).notNull().default(false),
  // Counts as done only once a coach confirms it, not when the family checks it
  coachConfirms: integer('coach_confirms', { mode: 'boolean' }).notNull().default(false),
  createdBy: text('created_by').references(() => users.id), // Null when imported
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index('tasks_team_idx').on(t.teamId)]);

// One per task per player. A coach confirming also fills in the family side
// (familyDoneVia = 'coach'), so parents see it as done.
export const taskAssignments = sqliteTable('task_assignments', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  taskId: text('task_id').notNull().references(() => tasks.id),
  teamId: text('team_id').notNull().references(() => teams.id),
  playerId: text('player_id').notNull().references(() => players.id),
  familyDoneAt: text('family_done_at'),
  familyDoneBy: text('family_done_by').references(() => users.id), // Null from a no-login link, a coach, or an import
  familyDoneVia: text('family_done_via', { enum: ['app', 'link', 'coach', 'import'] }),
  confirmedAt: text('confirmed_at'),
  confirmedBy: text('confirmed_by').references(() => users.id),
  note: text('note'), // Coach-only, e.g. "Paid cash"
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex('task_assignments_task_player_idx').on(t.taskId, t.playerId),
  index('task_assignments_team_player_idx').on(t.teamId, t.playerId),
]);

// Type exports
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Team = typeof teams.$inferSelect;
export type NewTeam = typeof teams.$inferInsert;
export type Player = typeof players.$inferSelect;
export type NewPlayer = typeof players.$inferInsert;
export type TemplateFormation = typeof templateFormations.$inferSelect;
export type NewTemplateFormation = typeof templateFormations.$inferInsert;
export type Game = typeof games.$inferSelect;
export type Tournament = typeof tournaments.$inferSelect;
export type TournamentFile = typeof tournamentFiles.$inferSelect;
export type NewGame = typeof games.$inferInsert;
export type Assignment = typeof assignments.$inferSelect;
export type NewAssignment = typeof assignments.$inferInsert;
export type Position = typeof positions.$inferSelect;
export type NewPosition = typeof positions.$inferInsert;
export type SitOut = typeof sitOuts.$inferSelect;
export type NewSitOut = typeof sitOuts.$inferInsert;
export type ShareLink = typeof shareLinks.$inferSelect;
export type NewShareLink = typeof shareLinks.$inferInsert;
export type Contact = typeof contacts.$inferSelect;
export type NewContact = typeof contacts.$inferInsert;
export type OAuthToken = typeof oauthTokens.$inferSelect;
export type NewOAuthToken = typeof oauthTokens.$inferInsert;
export type EmailLog = typeof emailLogs.$inferSelect;
export type NewEmailLog = typeof emailLogs.$inferInsert;
export type InboxThread = typeof inboxThreads.$inferSelect;
export type NewInboxThread = typeof inboxThreads.$inferInsert;
export type InboxMessage = typeof inboxMessages.$inferSelect;
export type NewInboxMessage = typeof inboxMessages.$inferInsert;
export type ThreadNote = typeof threadNotes.$inferSelect;
export type NewThreadNote = typeof threadNotes.$inferInsert;
export type TeamMember = typeof teamMembers.$inferSelect;
export type NewTeamMember = typeof teamMembers.$inferInsert;
export type TeamInvite = typeof teamInvites.$inferSelect;
export type NewTeamInvite = typeof teamInvites.$inferInsert;export type Guardian = typeof guardians.$inferSelect;
export type ParentInvite = typeof parentInvites.$inferSelect;
export type Practice = typeof practices.$inferSelect;
export type NewPractice = typeof practices.$inferInsert;
export type Rsvp = typeof rsvps.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type Announcement = typeof announcements.$inferSelect;
export type AnnouncementRecipient = typeof announcementRecipients.$inferSelect;
export type FamilyNote = typeof familyNotes.$inferSelect;
export type InboundEmail = typeof inboundEmails.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type PostMedia = typeof postMedia.$inferSelect;

export type Task = typeof tasks.$inferSelect;
export type TaskAssignment = typeof taskAssignments.$inferSelect;

// Jobs on an event: snacks, setting up the goals, taking them down. One family
// (or a staff member) covers each spot for everyone. `volunteer` jobs are
// taken by families themselves, `assigned` ones are handed out by staff; a
// family can give either back. Rules in utils/jobs.server.ts.
export const eventJobs = sqliteTable('event_jobs', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  eventType: text('event_type', { enum: ['game', 'practice'] }).notNull(),
  eventId: text('event_id').notNull(),
  title: text('title').notNull(),
  details: text('details'), // "Nut-free please"
  timing: text('timing', { enum: ['before', 'during', 'after'] }),
  mode: text('mode', { enum: ['volunteer', 'assigned'] }).notNull().default('volunteer'),
  spots: integer('spots').notNull().default(1),
  createdBy: text('created_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('event_jobs_event_idx').on(t.teamId, t.eventType, t.eventId),
]);

// Who covers a job: a family (one of its kids, `playerId`) or a staff member
// (`userId`). These rows are also the record of what each family has done.
export const eventJobSignups = sqliteTable('event_job_signups', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  jobId: text('job_id').notNull().references(() => eventJobs.id),
  teamId: text('team_id').notNull().references(() => teams.id),
  playerId: text('player_id').references(() => players.id),
  userId: text('user_id').references(() => users.id),
  signedUpBy: text('signed_up_by').references(() => users.id),
  via: text('via', { enum: ['app', 'coach'] }).notNull(),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex('event_job_signups_job_player_idx').on(t.jobId, t.playerId),
  uniqueIndex('event_job_signups_job_user_idx').on(t.jobId, t.userId),
  index('event_job_signups_team_player_idx').on(t.teamId, t.playerId),
]);

export type EventJob = typeof eventJobs.$inferSelect;
export type EventJobSignup = typeof eventJobSignups.$inferSelect;

// ---------------------------------------------------------------------------
// Team money ledger (utils/ledger.ts holds the rules, ledger.server.ts the
// reads and writes). Double entry: every transaction's entries add up to zero,
// amounts are whole cents, and nothing is edited or deleted; a mistake is
// undone with a reversal. Balances are always summed from the entries.
// The enums repeat the lists in utils/ledger.ts; ledger.server.ts checks at
// compile time that they match.

// What money is collected for: ref fees, a tournament, the hotel
export const ledgerItems = sqliteTable('ledger_items', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  name: text('name').notNull(),
  category: text('category', { enum: ['ref_fees', 'tournament', 'lodging_travel', 'uniform', 'other'] }).notNull().default('other'),
  details: text('details'), // Shown to families
  // Money can come back to families from it (a hotel deposit, a cancelled tournament)
  refundable: integer('refundable', { mode: 'boolean' }).notNull().default(false),
  // How much of it can come back (the $400 referee deposit in a $1,100 entry); null is all of it
  refundableCents: integer('refundable_cents'),
  dueDate: text('due_date'), // YYYY-MM-DD
  // How shares are worked out (ledgerShares holds who): 'split' divides totalCents
  // by weight, 'fixed' gives each person their own amount. Null on items made
  // before shares existed, which were charged directly.
  shareMode: text('share_mode', { enum: ['split', 'fixed'] }),
  totalCents: integer('total_cents'), // The expense's total, for split
  rounding: text('rounding', { enum: ['cent', 'dollar'] }).notNull().default('cent'),
  // Price of a full share, fixed on the first invoice so later joiners pay the same
  unitCents: integer('unit_cents'),
  settledAt: text('settled_at'), // Closed and settled: shares re-split on what was really paid out
  settledBy: text('settled_by').references(() => users.id),
  createdBy: text('created_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index('ledger_items_team_idx').on(t.teamId)]);

// Who shares an expense. Weight 2 is a full share and 1 a half (integers, so
// splits stay exact); fixedCents is the person's own amount on a 'fixed'
// expense. Editable: nothing reaches anyone's account until it's invoiced.
export const ledgerShares = sqliteTable('ledger_shares', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  itemId: text('item_id').notNull().references(() => ledgerItems.id),
  playerId: text('player_id').references(() => players.id),
  userId: text('user_id').references(() => users.id), // A staff member's own share
  weight: integer('weight').notNull().default(2),
  fixedCents: integer('fixed_cents'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('ledger_shares_item_idx').on(t.itemId),
  uniqueIndex('ledger_shares_item_player_idx').on(t.itemId, t.playerId),
  uniqueIndex('ledger_shares_item_user_idx').on(t.itemId, t.userId),
]);

// One family's bill: every share, change and cover not yet on an invoice, for
// all their kids. Never edited; anything later goes on the next one.
export const ledgerInvoices = sqliteTable('ledger_invoices', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  number: integer('number').notNull(), // Per team: 1, 2, 3...
  familyKey: text('family_key').notNull(), // "players:3,7" or "staff:12", as sent
  familyName: text('family_name').notNull(), // Snapshot, e.g. "Jacob & Benjamin McCutcheon"
  totalCents: integer('total_cents').notNull(),
  issuedBy: text('issued_by').notNull().references(() => users.id),
  issuedAt: text('issued_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  clientKey: text('client_key').notNull(),
}, (t) => [
  index('ledger_invoices_team_idx').on(t.teamId, t.id),
  uniqueIndex('ledger_invoices_number_idx').on(t.teamId, t.number),
  uniqueIndex('ledger_invoices_client_key_idx').on(t.teamId, t.clientKey),
]);

// What an invoice says, line by line, as it was when sent. Each ledger entry
// goes on one invoice at most.
export const ledgerInvoiceLines = sqliteTable('ledger_invoice_lines', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  invoiceId: text('invoice_id').notNull().references(() => ledgerInvoices.id),
  entryId: text('entry_id').notNull().references(() => ledgerEntries.id),
  playerId: text('player_id').references(() => players.id),
  userId: text('user_id').references(() => users.id),
  itemId: text('item_id').references(() => ledgerItems.id),
  label: text('label').notNull(), // "Your share of Quartz Hill Kickmas (Jacob)"
  cents: integer('cents').notNull(),
}, (t) => [
  index('ledger_invoice_lines_invoice_idx').on(t.invoiceId),
  uniqueIndex('ledger_invoice_lines_entry_idx').on(t.entryId),
  index('ledger_invoice_lines_player_idx').on(t.playerId),
]);

// Receipts and invoices kept with an expense, for the records. Staff only;
// families never see them. Public UploadThing URLs, like the feed: access is
// checked on the pages that list them.
export const ledgerItemFiles = sqliteTable('ledger_item_files', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  itemId: text('item_id').notNull().references(() => ledgerItems.id),
  fileKey: text('file_key').notNull(),
  url: text('url').notNull(),
  name: text('name').notNull(),
  size: integer('size').notNull().default(0),
  type: text('type').notNull().default(''),
  uploadedBy: text('uploaded_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('ledger_item_files_item_idx').on(t.itemId),
  uniqueIndex('ledger_item_files_key_idx').on(t.fileKey),
]);

// Games and practices an expense is for (a tournament is several games). Optional.
export const ledgerItemEvents = sqliteTable('ledger_item_events', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  itemId: text('item_id').notNull().references(() => ledgerItems.id),
  eventType: text('event_type', { enum: ['game', 'practice'] }).notNull(),
  eventId: text('event_id').notNull(),
}, (t) => [
  uniqueIndex('ledger_item_events_idx').on(t.itemId, t.eventType, t.eventId),
  index('ledger_item_events_event_idx').on(t.teamId, t.eventType, t.eventId),
]);

// The team fund, and any others (savings). Families see a fund's balance
// unless the team hides it.
export const ledgerFunds = sqliteTable('ledger_funds', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  name: text('name').notNull(),
  visibleToFamilies: integer('visible_to_families', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index('ledger_funds_team_idx').on(t.teamId)]);

export const ledgerTxns = sqliteTable('ledger_txns', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  kind: text('kind', {
    enum: ['charge', 'payment', 'cover', 'donation', 'transfer', 'expense', 'reimburse', 'credit', 'refund', 'vendor_refund', 'reversal', 'adjust', 'settle'],
  }).notNull(),
  itemId: text('item_id').references(() => ledgerItems.id), // What it was for
  fundId: text('fund_id').references(() => ledgerFunds.id),
  memo: text('memo'), // Shown to the families on it
  // Of a payout, the part that was a service or card fee (shown, and part of the cost)
  feeCents: integer('fee_cents'),
  method: text('method', { enum: ['venmo', 'zelle', 'card', 'cash', 'check', 'other'] }), // Money that moved outside the app
  // Who the money came from. A payer's name is shown only to that payer and staff,
  // since two households can share a kid.
  payerUserId: text('payer_user_id').references(() => users.id),
  payerName: text('payer_name'),
  occurredOn: text('occurred_on').notNull(), // YYYY-MM-DD
  reversesId: text('reverses_id'), // Unique: a transaction is reversed at most once
  clientKey: text('client_key').notNull(), // One per form, so a double submit posts once
  createdBy: text('created_by').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('ledger_txns_team_idx').on(t.teamId, t.id),
  index('ledger_txns_item_idx').on(t.itemId),
  uniqueIndex('ledger_txns_reverses_idx').on(t.reversesId),
  uniqueIndex('ledger_txns_client_key_idx').on(t.teamId, t.clientKey),
]);

// One line of a transaction. Exactly one of player/user/item/fund is set,
// matching accountType; cash has none. Positive is a debit (see ledger.ts).
// The foreign keys keep a player with money history from being deleted.
export const ledgerEntries = sqliteTable('ledger_entries', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  txnId: text('txn_id').notNull().references(() => ledgerTxns.id),
  teamId: text('team_id').notNull().references(() => teams.id),
  accountType: text('account_type', { enum: ['player', 'staff', 'item', 'fund', 'cash'] }).notNull(),
  playerId: text('player_id').references(() => players.id),
  userId: text('user_id').references(() => users.id), // Staff accounts
  itemId: text('item_id').references(() => ledgerItems.id),
  fundId: text('fund_id').references(() => ledgerFunds.id),
  cents: integer('cents').notNull(),
}, (t) => [
  index('ledger_entries_txn_idx').on(t.txnId),
  index('ledger_entries_team_account_idx').on(t.teamId, t.accountType),
  index('ledger_entries_player_idx').on(t.playerId),
]);

// "I sent it": a family says they paid. Nothing is posted until staff confirm
// it, with the amount that actually arrived.
export const ledgerClaims = sqliteTable('ledger_claims', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  userId: text('user_id').notNull().references(() => users.id), // The parent
  playerIds: text('player_ids').notNull(), // JSON array: the kids it's for
  cents: integer('cents').notNull(),
  method: text('method', { enum: ['venmo', 'zelle', 'card', 'cash', 'check', 'other'] }).notNull(),
  note: text('note'),
  status: text('status', { enum: ['pending', 'confirmed', 'dismissed'] }).notNull().default('pending'),
  txnId: text('txn_id').references(() => ledgerTxns.id),
  clientKey: text('client_key').notNull(),
  resolvedBy: text('resolved_by').references(() => users.id),
  resolvedAt: text('resolved_at'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('ledger_claims_team_status_idx').on(t.teamId, t.status),
  uniqueIndex('ledger_claims_client_key_idx').on(t.teamId, t.clientKey),
]);

// Where families send money: any number of Venmo and Zelle accounts per team
// (none is fine). Each has its own forwarding address, <provider>-<token>@<sending
// domain>, for the "paid you" / "sent you" emails (utils/payment-emails.ts).
// Removing one keeps the row, so its payments still read right and a forward
// still set up for it is quietly dropped instead of reaching "Emails to sort".
export const paymentAccounts = sqliteTable('payment_accounts', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  provider: text('provider', { enum: ['venmo', 'zelle'] }).notNull(),
  handle: text('handle').notNull(), // Venmo username without the @; a Zelle email or phone
  name: text('name'), // Whose account, as Zelle shows it to the sender (optional)
  emailToken: text('email_token').unique(), // Made on first visit to its setup page
  createdBy: text('created_by').references(() => users.id),
  removedAt: text('removed_at'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index('payment_accounts_team_idx').on(t.teamId)]);

// A "paid you" email (Venmo) or "sent you" email (Zelle, from the bank) that
// the coach's inbox forwarded to one of the team's payment accounts. Nothing
// is recorded until staff tap Record it, which posts the payment (clientKey
// `<provider>:<providerTxnId>`, so it can only post once). The table is still
// named for Venmo, which came first.
export const ledgerReceivedPayments = sqliteTable('ledger_venmo_payments', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  provider: text('provider', { enum: ['venmo', 'zelle'] }).notNull().default('venmo'),
  accountId: text('account_id').references(() => paymentAccounts.id), // Null before 0033
  inboundEmailId: text('inbound_email_id').references(() => inboundEmails.id),
  providerTxnId: text('venmo_txn_id').notNull(), // Venmo's Transaction ID, the bank's Zelle confirmation
  payerName: text('payer_name').notNull(), // As Venmo or the bank shows it
  cents: integer('cents').notNull(),
  note: text('note'), // Venmo's note, Zelle's memo
  sentTo: text('sent_to'), // The Venmo handle it went to, without the @ (Venmo only)
  paidOn: text('paid_on'), // YYYY-MM-DD, from the email
  // Who it's for, as matched from the note (invoice number or ref code), or picked by staff
  familyKey: text('family_key'), // "players:<id>,<id>" or "staff:<id>"
  matchedBy: text('matched_by'), // invoice | ref | payer | name | null
  verified: integer('verified', { mode: 'boolean' }).notNull().default(false), // From Venmo or the bank, and DMARC passed
  status: text('status', { enum: ['pending', 'recorded', 'dismissed'] }).notNull().default('pending'),
  txnId: text('txn_id').references(() => ledgerTxns.id),
  resolvedBy: text('resolved_by').references(() => users.id),
  resolvedAt: text('resolved_at'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('ledger_venmo_payments_team_status_idx').on(t.teamId, t.status),
  uniqueIndex('ledger_venmo_payments_txn_idx').on(t.teamId, t.providerTxnId),
]);

// Each time a payment's receipt was emailed to the family: automatically when a
// Venmo payment is recorded, when staff tick "Email a receipt", or sent later
// from the family's page. Append only, like the ledger.
export const ledgerReceipts = sqliteTable('ledger_receipts', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  teamId: text('team_id').notNull().references(() => teams.id),
  txnId: text('txn_id').notNull().references(() => ledgerTxns.id),
  sentTo: text('sent_to').notNull(), // JSON array of the family addresses it went to
  sentBy: text('sent_by').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index('ledger_receipts_txn_idx').on(t.teamId, t.txnId)]);

export type LedgerReceipt = typeof ledgerReceipts.$inferSelect;
export type LedgerItem = typeof ledgerItems.$inferSelect;
export type LedgerReceivedPayment = typeof ledgerReceivedPayments.$inferSelect;
export type PaymentAccount = typeof paymentAccounts.$inferSelect;
export type LedgerFund = typeof ledgerFunds.$inferSelect;
export type LedgerTxn = typeof ledgerTxns.$inferSelect;
export type LedgerClaim = typeof ledgerClaims.$inferSelect;
export type LedgerShare = typeof ledgerShares.$inferSelect;
export type LedgerItemFile = typeof ledgerItemFiles.$inferSelect;
export type LedgerInvoice = typeof ledgerInvoices.$inferSelect;
export type LedgerInvoiceLine = typeof ledgerInvoiceLines.$inferSelect;

// Club and league leads from /clubs, waiting to be forwarded to the CRM
// (docs/roadmap.md, Phase 1). Append only: a row is deleted once the CRM
// confirms it has the lead. Until the CRM exists, each lead is also emailed to
// the app's admins. `ipHash` (HMAC of the sender's IP) only rate-limits the
// form; the IP itself is never stored.
export const leadOutbox = sqliteTable('lead_outbox', {
  id: text('id').primaryKey().$defaultFn(() => newId()),
  payload: text('payload').notNull(), // JSON: the form's fields plus source, submittedAt, userAgent
  ipHash: text('ip_hash'),
  submittedAt: text('submitted_at').notNull(), // ISO, from the app server
  forwardedAt: text('forwarded_at'),
  attempts: integer('attempts').notNull().default(0),
}, (t) => [index('lead_outbox_ip_idx').on(t.ipHash, t.submittedAt)]);
