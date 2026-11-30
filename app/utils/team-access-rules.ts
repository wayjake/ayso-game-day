// Who a contact lets in, by the team's kind (roadmap Decision 3). Pure, unit
// tested; access-filters.server.ts says the same thing in SQL.
//
// On an adult team each player gets the app themselves, so only the player's
// own `self` contact counts. On a youth team it's the family, so every contact
// but a `self` one counts. Nothing about this is stored: it's worked out from
// the team's kind and the contact on every read, so changing either takes
// effect at once and switching back brings everything back.
import type { TeamKind } from "./team-words.ts";

export type Relationship = "parent" | "guardian" | "self" | "emergency" | null;

/** Whether a contact of this relationship links an account and grants access on a team of this kind */
export function contactGrantsAccess(kind: TeamKind, relationship: Relationship | string | null | undefined): boolean {
  return (relationship === "self") === (kind === "adult");
}
