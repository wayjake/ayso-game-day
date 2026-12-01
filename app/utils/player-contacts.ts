// An adult player's own contact details and emergency contact, as Add player
// and Edit player take them on an adult team (roadmap Phase 2). Pure, unit
// tested. The player's email is stored as their `self` contact, which is what
// lets them sign in (team-access-rules.ts); the emergency contact never does.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const CONTACT_MAX = 120;

export type AdultContactsForm = {
  email: string;
  phone: string;
  emergencyName: string;
  emergencyPhone: string;
  emergencyEmail: string;
};

export type AdultContacts = {
  /** The player's own email, lowercased, or null when the coach doesn't have it yet */
  email: string | null;
  phone: string | null;
  emergency: { name: string; phone: string | null; email: string | null } | null;
};

export type AdultContactsField = keyof AdultContactsForm;

const clean = (v: unknown) => String(v ?? "").trim();
const orNull = (v: string) => (v === "" ? null : v);

export function readAdultContactsForm(formData: { get(name: string): unknown }): AdultContactsForm {
  return {
    email: clean(formData.get("email")),
    phone: clean(formData.get("phone")),
    emergencyName: clean(formData.get("emergencyName")),
    emergencyPhone: clean(formData.get("emergencyPhone")),
    emergencyEmail: clean(formData.get("emergencyEmail")),
  };
}

export function parseAdultContacts(form: AdultContactsForm): { error: string; field: AdultContactsField } | { values: AdultContacts } {
  for (const [field, value] of Object.entries(form) as [AdultContactsField, string][]) {
    if (value.length > CONTACT_MAX) return { error: "That's too long. Keep it under 120 characters.", field };
  }
  const email = form.email.toLowerCase();
  if (email && !EMAIL_RE.test(email)) return { error: "Enter a valid email address for the player.", field: "email" };

  const emergencyEmail = form.emergencyEmail.toLowerCase();
  const anyEmergency = form.emergencyName || form.emergencyPhone || emergencyEmail;
  if (anyEmergency && !form.emergencyName) return { error: "Add the emergency contact's name.", field: "emergencyName" };
  if (anyEmergency && !form.emergencyPhone && !emergencyEmail) {
    return { error: "Add a phone number or email for the emergency contact.", field: "emergencyPhone" };
  }
  if (emergencyEmail && !EMAIL_RE.test(emergencyEmail)) return { error: "Enter a valid email address for the emergency contact.", field: "emergencyEmail" };
  if (emergencyEmail && emergencyEmail === email) {
    return { error: "The emergency contact needs a different email from the player's.", field: "emergencyEmail" };
  }

  return {
    values: {
      email: orNull(email),
      phone: orNull(form.phone),
      emergency: anyEmergency ? { name: form.emergencyName, phone: orNull(form.emergencyPhone), email: orNull(emergencyEmail) } : null,
    },
  };
}

// ---------------------------------------------------------------------------
// The relationship picker on the contacts pages (team.contacts.new / .edit).
// Adult teams have no parent contacts (roadmap Decision 7) and the player's own
// email is set on Edit player, so there they offer emergency contacts only. A
// contact keeps the relationship it already has, so editing one never changes
// it behind the coach's back.

export const RELATIONSHIPS = ["parent", "guardian", "self", "emergency"] as const;
export type ContactRelationship = (typeof RELATIONSHIPS)[number];

const RELATIONSHIP_LABELS: Record<ContactRelationship, string> = {
  parent: "Parent",
  guardian: "Guardian",
  self: "Self",
  emergency: "Emergency contact",
};

const isRelationship = (value: unknown): value is ContactRelationship =>
  RELATIONSHIPS.includes(value as ContactRelationship);

export function relationshipChoices(
  kind: "youth" | "adult",
  current?: string | null
): { value: ContactRelationship; label: string }[] {
  const allowed: ContactRelationship[] = kind === "adult" ? ["emergency"] : [...RELATIONSHIPS];
  if (isRelationship(current) && !allowed.includes(current)) allowed.unshift(current);
  return allowed.map((value) => ({
    value,
    label: kind === "adult" && value === "self" ? "The player's own email" : RELATIONSHIP_LABELS[value],
  }));
}

/**
 * The relationship a contacts form asked for. Null is "not set", which only a
 * youth team offers; an error when the team's kind doesn't offer it.
 */
export function readRelationship(
  kind: "youth" | "adult",
  value: unknown,
  current?: string | null
): { relationship: ContactRelationship | null } | { error: string } {
  if ((value === "" || value == null) && kind === "youth") return { relationship: null };
  if (relationshipChoices(kind, current).some((c) => c.value === value)) return { relationship: value as ContactRelationship };
  return kind === "adult"
    ? { error: "On an adult team this page adds emergency contacts. Set a player's own email on Edit player." }
    : { error: "Pick a relationship" };
}

// ---------------------------------------------------------------------------
// Roster import on an adult team: which player gets which email as their own
// (`self`) contact. An import adds what's missing and never changes who signs
// in, so a player who already has an email keeps it. Anything left off is
// explained in a note for the coach rather than failing the import.

export type ImportContactRow = {
  key: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  /** Set when the row updates a player already on the roster */
  existingPlayerId?: string | null;
};

/** Players on the team who already have their own email */
export type ExistingOwnEmail = { playerId: string; playerName: string; email: string };

export type ImportContact = { email: string | null; phone: string | null };

export function planImportContacts(
  rows: ImportContactRow[],
  existing: ExistingOwnEmail[]
): { contacts: Map<string, ImportContact>; notes: string[] } {
  const contacts = new Map<string, ImportContact>();
  const notes: string[] = [];
  const claimedInFile = new Map<string, string>(); // email -> name of the row that has it

  for (const row of rows) {
    const raw = clean(row.email);
    let email: string | null = raw.toLowerCase() || null;
    const phoneRaw = clean(row.phone);
    const phone = phoneRaw && phoneRaw.length <= CONTACT_MAX ? phoneRaw : null;

    if (email && (email.length > CONTACT_MAX || !EMAIL_RE.test(email))) {
      notes.push(`${row.name}: "${raw}" isn't a valid email, so it was left off.`);
      email = null;
    }

    const own = row.existingPlayerId ? existing.find((e) => e.playerId === row.existingPlayerId) : undefined;
    if (email && own) {
      if (own.email !== email) notes.push(`${row.name} keeps their current email, ${own.email}. The file had ${email}.`);
      email = null; // already has one: nothing to write
    }

    if (email) {
      const other = existing.find((e) => e.email === email && e.playerId !== row.existingPlayerId);
      if (other) {
        notes.push(`${row.name}: ${email} is already ${other.playerName}'s email, so it was left off. Each player needs their own.`);
        email = null;
      }
    }

    if (email) {
      const first = claimedInFile.get(email);
      if (first) {
        notes.push(`${row.name}: ${email} is also ${first}'s in this file, so it was left off. Each player needs their own.`);
        email = null;
      } else {
        claimedInFile.set(email, row.name);
      }
    }

    contacts.set(row.key, { email, phone });
  }

  return { contacts, notes };
}
