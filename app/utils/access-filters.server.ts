import { contacts, guardians } from "~/db";
import { sql } from "drizzle-orm";

// The SQL side of contactGrantsAccess (team-access-rules.ts, unit tested), so
// both read the same: on an adult team a contact counts only when it's the
// player's `self` email; on a youth team, only when it isn't. Worked out on
// every read from teams.kind and the contacts; nothing is stored.

/**
 * Guardian rows that grant access now (use in a query on `guardians`; it refers
 * to the unaliased table). The account's email must be a counting contact of
 * that player: on an adult team the player's self email, on a youth team any
 * other. A youth row with no contact at that email still counts, as before
 * (a parent whose contact email was changed after they joined).
 */
export const grantsAccess = () => sql`(
  case when exists (
    select 1 from contacts ac, users au
    where au.id = ${guardians.userId} and ac.player_id = ${guardians.playerId}
      and ac.relationship = 'self' and lower(trim(ac.email)) = lower(trim(au.email))
  ) then 'adult' else 'youth' end
) = (select at.kind from teams at where at.id = ${guardians.teamId})`;

/** Contacts that can link an account on their team (use in a query on `contacts`) */
export const linkingContact = () =>
  sql`(case when ${contacts.relationship} = 'self' then 'adult' else 'youth' end) = (select lt.kind from teams lt where lt.id = ${contacts.teamId})`;
