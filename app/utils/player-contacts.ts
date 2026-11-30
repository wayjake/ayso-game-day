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
