import { db, contacts, players } from "~/db";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import type { AdultContacts, ExistingOwnEmail, ImportContact } from "~/utils/player-contacts";

// An adult player's own (`self`) contact and their emergency contact, for Add
// player and Edit player on an adult team. The self email is what lets them
// sign in (access-filters.server.ts), so no two players on a team may share it:
// billing and jobs would otherwise have to decide whose account it is.

const firstOf = (playerId: string, relationship: "self" | "emergency") =>
  db
    .select()
    .from(contacts)
    .where(and(eq(contacts.playerId, playerId), eq(contacts.relationship, relationship)))
    .orderBy(asc(contacts.id))
    .limit(1)
    .then((rows) => rows[0] ?? null);

export async function getAdultContacts(playerId: string) {
  const [self, emergency] = await Promise.all([firstOf(playerId, "self"), firstOf(playerId, "emergency")]);
  return {
    email: self?.email || "",
    phone: self?.phone || "",
    emergencyName: emergency?.name || "",
    emergencyPhone: emergency?.phone || "",
    emergencyEmail: emergency?.email || "",
  };
}

/** The other player on the team whose own email this is, if any */
export async function playerWithEmail(teamId: string, email: string, exceptPlayerId?: string) {
  const [row] = await db
    .select({ id: players.id, name: players.name })
    .from(contacts)
    .innerJoin(players, eq(contacts.playerId, players.id))
    .where(
      and(
        eq(contacts.teamId, teamId),
        eq(contacts.relationship, "self"),
        sql`lower(trim(${contacts.email})) = ${email}`,
        exceptPlayerId ? ne(players.id, exceptPlayerId) : undefined,
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function emailTakenError(teamId: string, email: string | null, exceptPlayerId?: string) {
  if (!email) return null;
  const other = await playerWithEmail(teamId, email, exceptPlayerId);
  return other ? `${other.name} already uses that email. Each player needs their own email.` : null;
}

// Writes the player's self and emergency contacts: updates the first of each,
// adds one when missing, removes it when the form left it empty. Only the first
// of each is touched, so extra contacts added on the contacts pages stay.
export async function saveAdultContacts(teamId: string, playerId: string, playerName: string, values: AdultContacts) {
  const now = new Date().toISOString();
  const write = async (relationship: "self" | "emergency", row: { name: string; email: string; phone: string | null } | null) => {
    const existing = await firstOf(playerId, relationship);
    if (!row) {
      if (existing) await db.delete(contacts).where(eq(contacts.id, existing.id));
      return;
    }
    if (existing) await db.update(contacts).set({ ...row, updatedAt: now }).where(eq(contacts.id, existing.id));
    else await db.insert(contacts).values({ teamId, playerId, relationship, ...row });
  };
  const hasSelf = values.email || values.phone;
  await write("self", hasSelf ? { name: playerName, email: values.email ?? "", phone: values.phone } : null);
  const e = values.emergency;
  await write("emergency", e ? { name: e.name, email: e.email ?? "", phone: e.phone } : null);
}

/** Players on the team who already have their own (`self`) email, for an import */
export async function ownEmailsOnTeam(teamId: string): Promise<ExistingOwnEmail[]> {
  const rows = await db
    .select({ playerId: players.id, playerName: players.name, email: sql<string>`lower(trim(${contacts.email}))` })
    .from(contacts)
    .innerJoin(players, eq(contacts.playerId, players.id))
    .where(and(eq(contacts.teamId, teamId), eq(contacts.relationship, "self")))
    .orderBy(asc(contacts.id));
  return rows.filter((r) => r.email);
}

// Roster import's write: adds the player's own contact when they have none, or
// fills in a blank email or phone on it. Never deletes or replaces anything, so
// an update can't cost a player their sign-in or their emergency contact.
export async function addImportedOwnContact(teamId: string, playerId: string, playerName: string, values: ImportContact) {
  if (!values.email && !values.phone) return;
  const existing = await firstOf(playerId, "self");
  if (!existing) {
    await db.insert(contacts).values({ teamId, playerId, relationship: "self", name: playerName, email: values.email ?? "", phone: values.phone });
    return;
  }
  const patch: { email?: string; phone?: string } = {};
  if (values.email && !existing.email?.trim()) patch.email = values.email;
  if (values.phone && !existing.phone?.trim()) patch.phone = values.phone;
  if (Object.keys(patch).length) await db.update(contacts).set({ ...patch, updatedAt: new Date().toISOString() }).where(eq(contacts.id, existing.id));
}
