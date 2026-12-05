// Fills data/dev.db with a fictional team (Riverside Rockets) for UX screenshots.
// ERASES every table first. See scripts/demo/README.md.
// Run: npx tsx scripts/demo/seed.ts
import { demoAppUrl, demoDbUrl } from "./guard";
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import bcrypt from "bcryptjs";
import {
  db, users, teams, teamMembers, players, contacts, guardians, parentInvites, games, assignments,
  practices, tournaments, rsvps, conversations, conversationMembers, messages, messageReactions,
  conversationReads, announcements, announcementRecipients, posts, postMedia, postLikes, postComments,
  tasks, taskAssignments, eventJobs, eventJobSignups, ledgerItems, ledgerItemEvents, paymentAccounts,
  ledgerClaims, ledgerReceivedPayments,
} from "../../app/db";
import { newId } from "../../app/utils/ids";
import { saveShares, sendInvoices } from "../../app/utils/billing.server";
import { recordPayment } from "../../app/utils/ledger.server";

// Feed photos are served from public/demo/ (gitignored), copied from assets/
const assets = join(import.meta.dirname, "assets");
mkdirSync("public/demo", { recursive: true });
for (const f of readdirSync(assets)) copyFileSync(join(assets, f), join("public/demo", f));

const raw = createClient({ url: demoDbUrl });
const keep = new Set(["template_formations", "positions", "__drizzle_migrations"]);
const tables = (await raw.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'")).rows.map((r) => String(r.name));
await raw.execute("PRAGMA foreign_keys = OFF");
for (const t of tables) if (!keep.has(t)) await raw.execute(`DELETE FROM "${t}"`);

const T = (iso: string) => new Date(iso).getTime();
const at = (iso: string) => ({ id: newId(T(iso)), createdAt: iso.replace("T", " ").slice(0, 19) });
const pw = await bcrypt.hash("Testing123", 10);
const seen = JSON.stringify({ welcome: 1, announcements: 1 });

async function user(name: string, email: string, role: "coach" | "parent" | "assistant-coach" = "parent") {
  const [u] = await db.insert(users).values({ name, email, password: pw, role, toursSeen: seen }).returning();
  return u;
}

// Staff
const sam = await user("Sam Ortega", "coach@demo.benchtalk.app", "coach");
const priya = await user("Priya Nair", "priya@demo.benchtalk.app", "assistant-coach");
const dana = await user("Dana Wells", "dana@demo.benchtalk.app", "coach");

const [team] = await db.insert(teams).values({
  name: "Riverside Rockets", coachId: sam.id, format: "9v9", kind: "youth", ageGroup: "U12",
  season: "Fall 2026", region: "Region 42", teamNumber: "G12-07", gameArriveMinutes: 45, practiceArriveMinutes: 10,
}).returning();
await db.insert(teamMembers).values([
  { teamId: team.id, userId: sam.id, role: "coach", joinedAt: "2026-08-20" },
  { teamId: team.id, userId: priya.id, role: "assistant-coach", invitedBy: sam.id, joinedAt: "2026-08-22" },
  { teamId: team.id, userId: dana.id, role: "team-manager", invitedBy: sam.id, joinedAt: "2026-08-24" },
]);

// Players and families. `app` = a parent account exists and is linked.
const roster: { kid: string; num: number; pos: number[]; parent: string; email: string; app: boolean }[] = [
  { kid: "Mia Kim", num: 7, pos: [9, 10], parent: "Jordan Kim", email: "jordan.kim@example.com", app: true },
  { kid: "Ava Lopez", num: 4, pos: [4, 6], parent: "Maria Lopez", email: "maria.lopez@example.com", app: true },
  { kid: "Sofia Patel", num: 1, pos: [1], parent: "Raj Patel", email: "raj.patel@example.com", app: true },
  { kid: "Harper Chen", num: 11, pos: [7, 8], parent: "Lin Chen", email: "lin.chen@example.com", app: true },
  { kid: "Zoe Rivera", num: 9, pos: [9, 10], parent: "Carlos Rivera", email: "carlos.rivera@example.com", app: true },
  { kid: "Lily Brooks", num: 3, pos: [2, 3], parent: "Erin Brooks", email: "erin.brooks@example.com", app: true },
  { kid: "Nora Haddad", num: 6, pos: [6, 8], parent: "Sami Haddad", email: "sami.haddad@example.com", app: true },
  { kid: "Chloe Nguyen", num: 2, pos: [2, 4], parent: "Thao Nguyen", email: "thao.nguyen@example.com", app: true },
  { kid: "Isla Murphy", num: 8, pos: [7, 8], parent: "Kate Murphy", email: "kate.murphy@example.com", app: false },
  { kid: "Grace Okafor", num: 10, pos: [10, 6], parent: "Ngozi Okafor", email: "ngozi.okafor@example.com", app: true },
  { kid: "Emma Lindqvist", num: 5, pos: [3, 4], parent: "Johan Lindqvist", email: "johan.l@example.com", app: false },
  { kid: "Ruby Lopez", num: 12, pos: [3, 7], parent: "Maria Lopez", email: "maria.lopez@example.com", app: true },
];
const P: Record<string, { id: string; parentId?: string }> = {};
const parents: Record<string, typeof sam> = {};
for (const r of roster) {
  const [p] = await db.insert(players).values({
    teamId: team.id, coachId: sam.id, name: r.kid, jerseyNumber: r.num, preferredPositions: JSON.stringify(r.pos),
  }).returning();
  await db.insert(contacts).values({ teamId: team.id, playerId: p.id, name: r.parent, email: r.email, phone: "(555) 010-" + String(1000 + r.num).slice(1), relationship: "parent", isPrimary: true });
  P[r.kid] = { id: p.id };
  if (r.app) {
    parents[r.email] ??= await user(r.parent, r.email);
    await db.insert(guardians).values({ userId: parents[r.email].id, playerId: p.id, teamId: team.id });
    P[r.kid].parentId = parents[r.email].id;
  } else {
    await db.insert(parentInvites).values({ teamId: team.id, email: r.email, shareCode: newId().slice(-12), invitedBy: sam.id, expiresAt: "2026-12-31" });
  }
}
// A second parent in the Kim household
const alex = await user("Alex Kim", "alex.kim@example.com");
await db.insert(contacts).values({ teamId: team.id, playerId: P["Mia Kim"].id, name: "Alex Kim", email: "alex.kim@example.com", relationship: "parent" });
await db.insert(guardians).values({ userId: alex.id, playerId: P["Mia Kim"].id, teamId: team.id });
const jordan = parents["jordan.kim@example.com"];
const maria = parents["maria.lopez@example.com"];
const kidIds = roster.map((r) => P[r.kid].id);

// Schedule
const g = async (date: string, time: string, opponent: string, field: string, homeAway: "home" | "away", status: "scheduled" | "completed" = "scheduled", extra: Partial<typeof games.$inferInsert> = {}) => {
  const [row] = await db.insert(games).values({ teamId: team.id, gameDate: date, gameTime: time, opponent, field, homeAway, status, ...extra }).returning();
  return row;
};
const past1 = await g("2026-11-14", "09:00", "Westside Wildcats", "Lincoln Park Field 2", "home", "completed");
const past2 = await g("2026-11-21", "10:30", "Harbor Eagles", "Bayview Field 1", "away", "completed");
const past3 = await g("2026-11-28", "09:00", "Mesa Strikers", "Lincoln Park Field 2", "home", "completed");
const next = await g("2026-12-05", "09:00", "Blue Thunder", "Lincoln Park Field 3", "home", "scheduled", {
  familyNotes: "Wear the blue home kit. Bring a full water bottle and shin guards.",
  notes: JSON.stringify({ text: "Work on switching play. Sofia in goal Q1-Q2.", quarterFormations: { "1": 0, "2": 0, "3": 0, "4": 0 } }),
});
const [cup] = await db.insert(tournaments).values({
  teamId: team.id, name: "Winter Kickoff Cup", startDate: "2026-12-12", endDate: "2026-12-13", location: "Oak Valley Sports Complex",
  notes: "Check-in opens 7:30 AM Saturday at the tournament tent. Team photo after the first game.", createdBy: sam.id,
}).returning();
const cup1 = await g("2026-12-12", "08:30", "Valley United", "Oak Valley Field 5", "home", "scheduled", { tournamentId: cup.id });
const cup2 = await g("2026-12-12", "13:00", "North County FC", "Oak Valley Field 2", "away", "scheduled", { tournamentId: cup.id });
const cup3 = await g("2026-12-13", "10:00", "Coastal Rays", "Oak Valley Field 5", "home", "scheduled", { tournamentId: cup.id });

// Weekly practices, Tue and Thu
const series = newId();
const practiceRows: { id: string; practiceDate: string }[] = [];
for (const d of ["2026-11-17", "2026-11-19", "2026-11-24", "2026-12-01", "2026-12-03", "2026-12-08", "2026-12-10", "2026-12-15", "2026-12-17"]) {
  const [row] = await db.insert(practices).values({
    teamId: team.id, seriesId: series, practiceDate: d, startTime: "17:30", endTime: "19:00", location: "Lincoln Park Field 1",
    notes: d === "2026-12-10" ? "Lights are out, so we're done at 6:45." : null, createdBy: sam.id,
  }).returning();
  practiceRows.push(row);
}
const prac8 = practiceRows.find((p) => p.practiceDate === "2026-12-08")!;

// Lineup for the next game and the last one: 9 on, 3 off each quarter
const nine = [1, 2, 3, 4, 6, 7, 8, 10, 9];
const abbr: Record<number, string> = { 1: "GK", 2: "RB", 3: "LB", 4: "CB", 6: "CDM", 7: "RM", 8: "LM", 10: "CF", 9: "CF" };
for (const game of [past3, next]) {
  for (let q = 1; q <= 4; q++) {
    const order = kidIds.map((_, i) => kidIds[(i + (q - 1) * 3) % kidIds.length]);
    const keeper = q <= 2 ? P["Sofia Patel"].id : P["Nora Haddad"].id;
    const field = [keeper, ...order.filter((id) => id !== keeper)].slice(0, 9);
    for (let i = 0; i < 9; i++) await db.insert(assignments).values({ gameId: game.id, playerId: field[i], positionNumber: nine[i], positionName: abbr[nine[i]], quarter: q });
  }
}

// RSVPs for Saturday's game and Tuesday's practice
const nextAnswers: Record<string, "yes" | "no" | "maybe"> = {
  "Ava Lopez": "yes", "Ruby Lopez": "yes", "Sofia Patel": "yes", "Harper Chen": "yes", "Zoe Rivera": "yes",
  "Lily Brooks": "no", "Nora Haddad": "yes", "Chloe Nguyen": "maybe", "Grace Okafor": "yes",
};
for (const [kid, status] of Object.entries(nextAnswers)) {
  await db.insert(rsvps).values({ teamId: team.id, playerId: P[kid].id, eventType: "game", eventId: next.id, status, respondedBy: P[kid].parentId ?? sam.id, note: kid === "Lily Brooks" ? "Grandma's birthday" : null });
}
for (const kid of ["Ava Lopez", "Ruby Lopez", "Harper Chen", "Grace Okafor", "Zoe Rivera"]) {
  await db.insert(rsvps).values({ teamId: team.id, playerId: P[kid].id, eventType: "practice", eventId: prac8.id, status: "yes", respondedBy: P[kid].parentId! });
}

// Jobs on Saturday's game
const [snacks] = await db.insert(eventJobs).values({ teamId: team.id, eventType: "game", eventId: next.id, title: "Halftime snacks", details: "Orange slices and water. Nut-free please.", timing: "during", mode: "volunteer", spots: 1, createdBy: dana.id }).returning();
const [goals] = await db.insert(eventJobs).values({ teamId: team.id, eventType: "game", eventId: next.id, title: "Set up goals and flags", timing: "before", mode: "assigned", spots: 2, createdBy: dana.id }).returning();
await db.insert(eventJobs).values({ teamId: team.id, eventType: "game", eventId: next.id, title: "Take down goals", timing: "after", mode: "volunteer", spots: 2, createdBy: dana.id });
await db.insert(eventJobSignups).values([
  { jobId: snacks.id, teamId: team.id, playerId: P["Sofia Patel"].id, signedUpBy: P["Sofia Patel"].parentId, via: "app" },
  { jobId: goals.id, teamId: team.id, playerId: P["Zoe Rivera"].id, signedUpBy: dana.id, via: "coach" },
]);

// Jobs already done on past games
for (const [gm, who] of [[past1, ["Ava Lopez", "Harper Chen", "Grace Okafor"]], [past2, ["Zoe Rivera", "Nora Haddad", "Chloe Nguyen"]], [past3, ["Sofia Patel", "Mia Kim", "Lily Brooks"]]] as const) {
  const [s1] = await db.insert(eventJobs).values({ teamId: team.id, eventType: "game", eventId: gm.id, title: "Halftime snacks", timing: "during", mode: "volunteer", spots: 1, createdBy: dana.id }).returning();
  const [s2] = await db.insert(eventJobs).values({ teamId: team.id, eventType: "game", eventId: gm.id, title: "Set up goals and flags", timing: "before", mode: "assigned", spots: 2, createdBy: dana.id }).returning();
  await db.insert(eventJobSignups).values([
    { jobId: s1.id, teamId: team.id, playerId: P[who[0]].id, signedUpBy: P[who[0]].parentId ?? dana.id, via: "app" },
    { jobId: s2.id, teamId: team.id, playerId: P[who[1]].id, signedUpBy: dana.id, via: "coach" },
    { jobId: s2.id, teamId: team.id, playerId: P[who[2]].id, signedUpBy: dana.id, via: "coach" },
  ]);
}

// Messages: team chat, a direct thread, a group, a channel
const [chat] = await db.insert(conversations).values({ teamId: team.id, kind: "team", createdAt: "2026-08-20 18:00:00" }).returning();
const say = async (conversationId: string, senderId: string, body: string, iso: string, parentId?: string) => {
  const t = at(iso);
  const [m] = await db.insert(messages).values({ ...t, conversationId, senderId, body, parentId: parentId ?? null }).returning();
  await db.update(conversations).set({ lastMessageAt: t.createdAt, lastMessagePreview: body.slice(0, 120) }).where((await import("drizzle-orm")).eq(conversations.id, conversationId));
  return m;
};
const m1 = await say(chat.id, sam.id, "Great effort Saturday, Rockets! 3-1 over the Strikers. So proud of how we kept our shape in the second half. ⚽️", "2026-11-28T19:05:00Z");
await say(chat.id, parents["lin.chen@example.com"].id, "That second goal from Zoe 🔥", "2026-11-28T19:20:00Z", m1.id);
await say(chat.id, parents["raj.patel@example.com"].id, "Thanks coaches! Sofia hasn't stopped talking about the save.", "2026-11-28T20:02:00Z", m1.id);
const m2 = await say(chat.id, dana.id, "Reminder: Winter Kickoff Cup entry is on the next invoice. Hotel block info is in #tournament-weekend.", "2026-12-01T16:30:00Z");
await say(chat.id, sam.id, "Practice Thursday is on as usual. Bring a ball if you have one, we're doing 1v1 stations.", "2026-12-02T22:10:00Z");
await say(chat.id, parents["carlos.rivera@example.com"].id, "Can someone share the field map for Oak Valley?", "2026-12-03T15:40:00Z");
await say(chat.id, priya.id, "Posting it in #tournament-weekend now!", "2026-12-03T15:52:00Z");
await db.insert(messageReactions).values([
  { messageId: m1.id, userId: jordan.id, emoji: "❤️" }, { messageId: m1.id, userId: maria.id, emoji: "❤️" },
  { messageId: m1.id, userId: parents["ngozi.okafor@example.com"].id, emoji: "🎉" }, { messageId: m2.id, userId: jordan.id, emoji: "👍" },
]);

const [dm] = await db.insert(conversations).values({ teamId: team.id, kind: "direct", staffUserId: sam.id, parentUserId: jordan.id, familyEmail: "jordan.kim@example.com", createdAt: "2026-11-30 17:00:00" }).returning();
await say(dm.id, jordan.id, "Hi Coach Sam, Mia has a dentist appointment Thursday so she'll be about 20 minutes late to practice.", "2026-12-02T17:12:00Z");
await say(dm.id, sam.id, "No problem, thanks for letting me know! She can jump in at the scrimmage.", "2026-12-02T17:40:00Z");
await say(dm.id, jordan.id, "Also, is she still in goal for a quarter on Saturday? She's been practicing in the backyard 😄", "2026-12-03T16:05:00Z");
await db.update(conversations).set({ needsReply: true }).where((await import("drizzle-orm")).eq(conversations.id, dm.id));

const [dm2] = await db.insert(conversations).values({ teamId: team.id, kind: "direct", staffUserId: sam.id, parentUserId: maria.id, familyEmail: "maria.lopez@example.com", createdAt: "2026-11-20 17:00:00" }).returning();
await say(dm2.id, maria.id, "Ruby rolled her ankle at school, we'll see how she is by Saturday.", "2026-11-26T18:00:00Z");
await say(dm2.id, sam.id, "Thanks Maria, hope she feels better. Keep me posted.", "2026-11-26T18:30:00Z");

const [group] = await db.insert(conversations).values({ teamId: team.id, kind: "group", name: "Saturday carpool", createdBy: jordan.id, createdAt: "2026-12-01 20:00:00" }).returning();
for (const u of [jordan, maria, parents["lin.chen@example.com"]]) await db.insert(conversationMembers).values({ conversationId: group.id, userId: u.id, familyEmail: u.email, addedBy: jordan.id });
await say(group.id, jordan.id, "I can drive 3 kids to Oak Valley on Saturday the 12th. Leaving 7:00 from the school lot.", "2026-12-01T20:05:00Z");
await say(group.id, maria.id, "Yes please! Ava and Ruby 🙏", "2026-12-01T20:20:00Z");

const [channel] = await db.insert(conversations).values({ teamId: team.id, kind: "channel", name: "tournament-weekend", audience: "everyone", topic: "Hotel, maps and schedule for the Winter Kickoff Cup", staffOnlyPosts: true, createdBy: dana.id, createdAt: "2026-11-30 16:00:00" }).returning();
await say(channel.id, dana.id, "Hotel block at the Oak Valley Inn, $139/night, book by Dec 5 with code ROCKETS.", "2026-11-30T16:10:00Z");
await say(channel.id, priya.id, "Field map: Fields 2 and 5 are by the north lot. Tent is next to Field 5.", "2026-12-03T15:55:00Z");

// Everyone has read everything except the latest few
const drizzle = await import("drizzle-orm");
const lastIn = async (cid: string, skip = 0) => {
  const rows = await db.select({ id: messages.id }).from(messages).where(drizzle.eq(messages.conversationId, cid)).orderBy(drizzle.desc(messages.id));
  return rows[skip]?.id ?? null;
};
await db.insert(conversationReads).values([
  { conversationId: chat.id, userId: sam.id, lastReadMessageId: await lastIn(chat.id, 2) },
  { conversationId: dm.id, userId: sam.id, lastReadMessageId: await lastIn(dm.id, 1) },
  { conversationId: dm2.id, userId: sam.id, lastReadMessageId: await lastIn(dm2.id) },
  { conversationId: channel.id, userId: sam.id, lastReadMessageId: await lastIn(channel.id) },
  { conversationId: chat.id, userId: jordan.id, lastReadMessageId: await lastIn(chat.id, 3) },
  { conversationId: dm.id, userId: jordan.id, lastReadMessageId: await lastIn(dm.id) },
  { conversationId: group.id, userId: jordan.id, lastReadMessageId: await lastIn(group.id) },
  { conversationId: channel.id, userId: jordan.id, lastReadMessageId: await lastIn(channel.id, 1) },
]);

// Announcement with "Got it", tracked per family
const annT = at("2026-12-01T18:00:00Z");
const [ann] = await db.insert(announcements).values({
  ...annT, teamId: team.id, sentBy: sam.id, ask: "ack", fromEmail: "coach@demo.benchtalk.app",
  subject: "Winter Kickoff Cup: schedule and what to bring",
  body: "Hi Rockets families,\n\nWe play three games at the Winter Kickoff Cup on Dec 12–13 at Oak Valley Sports Complex. Please arrive 45 minutes before each game.\n\nBring: both kits, shin guards, water, a chair and snacks for the day.\n\nTap Got it so I know you've seen this. Thanks!\n\nCoach Sam",
}).returning();
const annMsg = await say(chat.id, sam.id, `${ann.subject}\n\n${ann.body}`, "2026-12-01T18:00:00Z");
await db.update(messages).set({ announcementId: ann.id }).where(drizzle.eq(messages.id, annMsg.id));
const families = [...new Map(roster.map((r) => [r.email, r])).values()];
let i = 0;
for (const f of families) {
  const kids = roster.filter((r) => r.email === f.email).map((r) => r.kid.split(" ")[0]).join(", ");
  const state = i++ % 4;
  await db.insert(announcementRecipients).values({
    announcementId: ann.id, teamId: team.id, familyEmail: f.email, familyLabel: `${f.parent.split(" ")[1]} (${kids})`, sentToEmail: f.email,
    parentUserId: parents[f.email]?.id ?? null, conversationId: chat.id, messageId: annMsg.id, ackToken: newId(), status: "sent",
    sentAt: "2026-12-01 18:00:05", deliveredAt: "2026-12-01 18:00:09",
    openedAt: state < 3 ? "2026-12-01 19:10:00" : null,
    acknowledgedAt: state < 2 && f.email !== "jordan.kim@example.com" ? "2026-12-01 19:12:00" : null,
    acknowledgedVia: state < 2 && f.email !== "jordan.kim@example.com" ? (parents[f.email] ? "app" : "email") : null,
    repliedAt: f.email === "carlos.rivera@example.com" ? "2026-12-01 21:00:00" : null,
  });
}

// Feed
const post = async (authorId: string, caption: string, img: string, iso: string) => {
  const t = at(iso);
  const [p] = await db.insert(posts).values({ ...t, teamId: team.id, authorId, caption }).returning();
  await db.insert(postMedia).values({ postId: p.id, type: "image", url: `/demo/${img}.svg`, displayUrl: `/demo/${img}.svg`, thumbUrl: `/demo/${img}.svg`, fileKey: `demo-${img}-${p.id}`, width: 1200, height: 900 });
  return p;
};
const f1 = await post(parents["raj.patel@example.com"].id, "Season opener vibes ☀️", "feed-4", "2026-11-14T20:00:00Z");
const f2 = await post(sam.id, "Team huddle before the Harbor Eagles game. Proud of this group.", "feed-2", "2026-11-21T19:00:00Z");
const f3 = await post(parents["lin.chen@example.com"].id, "Zoe's goal in the second half! 🚀", "feed-1", "2026-11-28T19:30:00Z");
const f4 = await post(dana.id, "The Winter Kickoff Cup trophy is waiting for us 👀", "feed-3", "2026-12-02T18:00:00Z");
for (const [p, likers] of [[f4, [jordan, maria, sam]], [f3, [jordan, maria, sam, priya, dana]], [f2, [jordan, maria]], [f1, [sam]]] as const) {
  for (const u of likers) await db.insert(postLikes).values({ postId: p.id, userId: u.id });
}
await db.insert(postComments).values([
  { ...at("2026-11-28T19:45:00Z"), postId: f3.id, userId: jordan.id, clientId: newId(), body: "What a strike!" },
  { ...at("2026-11-28T20:10:00Z"), postId: f3.id, userId: sam.id, clientId: newId(), body: "Textbook finish. We worked on that all week." },
  { ...at("2026-12-02T18:30:00Z"), postId: f4.id, userId: maria.id, clientId: newId(), body: "Let's go Rockets!" },
]);

// Tasks
const task = async (v: Partial<typeof tasks.$inferInsert> & { title: string }, done: (kid: string, idx: number) => "none" | "family" | "confirmed") => {
  const [t] = await db.insert(tasks).values({ teamId: team.id, createdBy: dana.id, ...v }).returning();
  let idx = 0;
  for (const r of roster) {
    const s = done(r.kid, idx++);
    await db.insert(taskAssignments).values({
      taskId: t.id, teamId: team.id, playerId: P[r.kid].id,
      familyDoneAt: s !== "none" ? "2026-11-25 18:00:00" : null, familyDoneBy: s !== "none" ? P[r.kid].parentId ?? null : null,
      familyDoneVia: s !== "none" ? (P[r.kid].parentId ? "app" : "link") : null,
      confirmedAt: s === "confirmed" ? "2026-11-26 10:00:00" : null, confirmedBy: s === "confirmed" ? dana.id : null,
    });
  }
};
await task({ title: "Sign the player code of conduct", link: "https://example.com/code-of-conduct", dueDate: "2026-11-20", perFamily: true }, (k, n) => (n < 10 && k !== "Mia Kim" ? "family" : n < 10 ? "family" : "none"));
await task({ title: "Pay the $85 uniform fee", details: "Venmo @rockets-team or cash at practice.", dueDate: "2026-12-05", coachConfirms: true }, (k, n) => (n % 3 === 0 ? "confirmed" : n % 3 === 1 ? "family" : "none"));
await task({ title: "Upload a copy of your player's birth certificate", details: "Needed for tournament check-in.", dueDate: "2026-12-08" }, (k, n) => (n < 5 && k !== "Mia Kim" ? "family" : "none"));

// Finances
await db.insert(paymentAccounts).values([
  { teamId: team.id, provider: "venmo", handle: "rockets-team", name: "Dana Wells", createdBy: dana.id, emailToken: "demo4k2m9x7q" },
  { teamId: team.id, provider: "zelle", handle: "dana@demo.benchtalk.app", name: "Dana Wells", createdBy: dana.id },
]);
const members = kidIds.map((id) => ({ type: "player" as const, id }));
const [refs] = await db.insert(ledgerItems).values({ teamId: team.id, name: "Fall referee fees", category: "ref_fees", details: "Referees for 8 regular season games.", dueDate: "2026-11-30", shareMode: "split", totalCents: 72000, rounding: "dollar", createdBy: dana.id }).returning();
await saveShares(team.id, refs.id, members.map((m) => ({ member: m, weight: 2, fixedCents: null })));
for (const gm of [past1, past2, past3, next]) await db.insert(ledgerItemEvents).values({ teamId: team.id, itemId: refs.id, eventType: "game", eventId: gm.id });
await sendInvoices(team.id, dana.id, "demo-inv-1", demoAppUrl);
let n = 0;
for (const r of roster) {
  if (r.kid === "Ruby Lopez" || r.kid === "Mia Kim") continue;
  if (n++ >= 7) break;
  await recordPayment({ teamId: team.id, createdBy: dana.id, clientKey: `demo-pay-${r.kid}`, members: [{ type: "player", id: P[r.kid].id }], cents: 6000, method: n % 2 ? "venmo" : "zelle", occurredOn: "2026-11-2" + n, payerName: r.parent, payerUserId: P[r.kid].parentId ?? null });
}
// Maria pays for both girls
await recordPayment({ teamId: team.id, createdBy: dana.id, clientKey: "demo-pay-lopez", members: [{ type: "player", id: P["Ava Lopez"].id }, { type: "player", id: P["Ruby Lopez"].id }], cents: 12000, method: "venmo", occurredOn: "2026-11-24", payerName: "Maria Lopez", payerUserId: maria.id });

const [cupFee] = await db.insert(ledgerItems).values({ teamId: team.id, name: "Winter Kickoff Cup entry", category: "tournament", details: "Entry fee plus a $400 referee deposit that comes back after the cup.", refundable: true, refundableCents: 40000, dueDate: "2026-12-10", shareMode: "split", totalCents: 110000, rounding: "dollar", createdBy: dana.id }).returning();
await saveShares(team.id, cupFee.id, members.map((m) => ({ member: m, weight: 2, fixedCents: null })));
for (const gm of [cup1, cup2, cup3]) await db.insert(ledgerItemEvents).values({ teamId: team.id, itemId: cupFee.id, eventType: "game", eventId: gm.id });
const [uniform] = await db.insert(ledgerItems).values({ teamId: team.id, name: "Team hoodies", category: "uniform", details: "Optional. Navy, name on the back.", shareMode: "fixed", createdBy: dana.id }).returning();
await saveShares(team.id, uniform.id, [P["Mia Kim"].id, P["Ava Lopez"].id, P["Zoe Rivera"].id, P["Grace Okafor"].id].map((id) => ({ member: { type: "player" as const, id }, weight: 2, fixedCents: 4200 })));
// Send the cup and hoodies to most families; leave two not invoiced yet
await sendInvoices(team.id, dana.id, "demo-inv-2", demoAppUrl);

const [party] = await db.insert(ledgerItems).values({ teamId: team.id, name: "End of season party", category: "other", details: "Pizza and medals at Rossi's.", dueDate: "2026-12-20", shareMode: "split", totalCents: 24000, rounding: "dollar", createdBy: dana.id }).returning();
await saveShares(team.id, party.id, members.map((m) => ({ member: m, weight: 2, fixedCents: null })));

// Jordan says they paid; a Venmo email arrived for Carlos
await db.insert(ledgerClaims).values({ teamId: team.id, userId: jordan.id, playerIds: JSON.stringify([P["Mia Kim"].id]), cents: 6000, method: "venmo", note: "Ref fees for Mia", clientKey: "demo-claim-1", createdAt: "2026-12-02 21:00:00" });
await db.insert(ledgerReceivedPayments).values({ teamId: team.id, provider: "venmo", providerTxnId: "4419020000000001", payerName: "Carlos Rivera", cents: 9200, note: "Rockets cup + refs BT-", sentTo: "rockets-team", paidOn: "2026-12-03", familyKey: `players:${P["Zoe Rivera"].id}`, matchedBy: "name", verified: true });

console.log(JSON.stringify({ team: team.code, coach: sam.email, parent: jordan.email, nextGame: next.id, cup: cup.id, dm: dm.id, chat: chat.id, refs: refs.id, cupFee: cupFee.id, mia: P["Mia Kim"].id, announcement: ann.id, post: f3.id }, null, 2));
