// The words a screen, push or email uses for the people on a team, picked by the
// team's kind (docs/roadmap.md, Phase 2). On a youth team the kids play and
// their families get the app; on an adult team each player gets it themselves.
// Pick words per team, never per account: one person can be a parent on one
// team and a player on another. Pure, unit tested.
//
// On adult teams say "players", never "athletes" or "members".

export type TeamKind = "youth" | "adult";

export const TEAM_KINDS: readonly TeamKind[] = ["youth", "adult"];

// Anything that isn't "adult" reads as youth, the default for every team today
export function teamKindOf(value: unknown): TeamKind {
  return value === "adult" ? "adult" : "youth";
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name.trim();

// "Ava", "Mia & Leo", "Ava, Mia & Leo"
export function andNames(names: string[]) {
  const list = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} & ${list[list.length - 1]}`;
}

// "Ava's", "James'"
export const possessive = (name: string) => `${name}${name.endsWith("s") ? "'" : "'s"}`;

export type TeamWords = {
  kind: TeamKind;
  /** The unit that's invited, messaged and billed: "family" / "player" */
  family: string;
  /** "families" / "players" */
  families: string;
  /** "Family" / "Player", for the start of a sentence or a heading */
  Family: string;
  /** "Families" / "Players", also the tab name */
  Families: string;
  /** Who a parent or player is answering for: "your kids" / "you" */
  yourKids: string;
  /** "Your kids" / "You" */
  YourKids: string;
  /** The people who play: "kids" / "players" */
  kids: string;
  /** One account that gets the team's pushes and emails: "parent" / "player" */
  parent: string;
  /** "parents" / "players" */
  parents: string;
  /** The email a family is reached at: "parent email" / "email" */
  parentEmail: string;
  /**
   * What to call one household by its players' names: "Mia & Leo's family" on a
   * youth team, the player's first name ("Ava") on an adult team, where a
   * household is one player.
   */
  householdName: (playerNames: string[]) => string;
};

const youth: TeamWords = {
  kind: "youth",
  family: "family",
  families: "families",
  Family: "Family",
  Families: "Families",
  yourKids: "your kids",
  YourKids: "Your kids",
  kids: "kids",
  parent: "parent",
  parents: "parents",
  parentEmail: "parent email",
  householdName: (playerNames) => {
    const names = andNames(playerNames.map(firstName));
    return names ? `${possessive(names)} family` : "A family";
  },
};

const adult: TeamWords = {
  kind: "adult",
  family: "player",
  families: "players",
  Family: "Player",
  Families: "Players",
  yourKids: "you",
  YourKids: "You",
  kids: "players",
  parent: "player",
  parents: "players",
  parentEmail: "email",
  householdName: (playerNames) => andNames(playerNames.map(firstName)) || "A player",
};

/**
 * What the family app calls one player on someone's own list: their first name
 * on a youth team ("Ava"), "You" on an adult team, where the player is the
 * person signed in.
 */
export function playerLabel(kind: TeamKind | null | undefined, playerName: string) {
  return kind === "adult" ? "You" : firstName(playerName);
}

export function teamWords(kind: TeamKind | null | undefined): TeamWords {
  return kind === "adult" ? adult : youth;
}

/**
 * The two cards a coach picks from when starting a team (signup and New team).
 * Kept here rather than in the component, since the youth card has to say
 * "families".
 */
export const TEAM_KIND_CHOICES: readonly { kind: TeamKind; label: string; hint: string }[] = [
  {
    kind: "youth",
    label: "Youth team",
    hint: "Kids play, and their families get the app: the schedule, messages and invoices.",
  },
  {
    kind: "adult",
    label: "Adult team",
    hint: "Players get the app themselves. No family contacts, just each player's own email.",
  },
];

/**
 * What the team's `ageGroup` column is called: a youth team's age group
 * ("U12"), an adult team's division ("Over 30", "Div 2"). One column, so
 * switching kind keeps it.
 */
export function ageGroupLabel(kind: TeamKind | null | undefined) {
  return kind === "adult" ? "Division" : "Age group";
}

/**
 * Read a team kind from a form. Null when it's missing or not one of the two,
 * so a form can ask again instead of quietly making a youth team.
 */
export function parseTeamKind(value: unknown): TeamKind | null {
  return value === "youth" || value === "adult" ? value : null;
}
