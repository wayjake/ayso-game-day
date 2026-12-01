import { db, teams } from "~/db";
import type { TeamKind } from "~/utils/team-words";

// Every team the app makes is made here (signup and New team), so the kind and
// the defaults are decided once. The roster-import MCP keeps its own insert
// because it runs outside the app with its own imports.

export type NewTeam = {
  name: string;
  coachId: string;
  format: "7v7" | "9v9" | "11v11";
  kind: TeamKind;
  /** A youth team's age group, or an adult team's division */
  ageGroup?: string | null;
  season?: string | null;
  /** League details: youth teams only */
  region?: string | null;
  teamNumber?: string | null;
};

const clean = (value: string | null | undefined) => value?.trim() || null;

export async function createTeam(team: NewTeam) {
  const youth = team.kind === "youth";
  const [created] = await db
    .insert(teams)
    .values({
      name: team.name.trim(),
      coachId: team.coachId,
      format: team.format,
      kind: team.kind,
      ageGroup: clean(team.ageGroup),
      season: clean(team.season) ?? `${new Date().getFullYear()} Season`,
      region: youth ? clean(team.region) : null,
      teamNumber: youth ? clean(team.teamNumber) : null,
    })
    .returning({ id: teams.id, code: teams.code });
  return created;
}

export const GAME_FORMATS = ["7v7", "9v9", "11v11"] as const;

export function parseFormat(value: unknown): NewTeam["format"] | null {
  return GAME_FORMATS.includes(value as NewTeam["format"]) ? (value as NewTeam["format"]) : null;
}
