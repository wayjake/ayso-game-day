import { useRouteLoaderData } from "react-router";
import type { loader as teamLoader } from "~/routes/team";
import { teamKindOf, teamWords, type TeamKind } from "~/utils/team-words";

/**
 * The kind of the team whose pages are open, read from the team layout's
 * loader (`routes/team.tsx`), so pages and components under it don't each
 * load it. Youth anywhere outside a team's pages: text there belongs to a
 * person who may be on both kinds of team, so it must not use team words.
 */
export function useTeamKind(): TeamKind {
  const layout = useRouteLoaderData<typeof teamLoader>("routes/team");
  return teamKindOf(layout?.team.kind);
}

/** `teamWords()` for the team whose pages are open (see useTeamKind) */
export function useTeamWords() {
  return teamWords(useTeamKind());
}
