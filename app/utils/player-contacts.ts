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
