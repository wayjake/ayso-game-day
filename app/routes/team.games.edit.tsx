import type { Route } from "./+types/team.games.edit";
import { Form, Link, data, redirect } from "react-router";
import { getUser } from "~/utils/auth.server";
import { requireTeamAccess } from "~/utils/team-access.server";
import { db, games } from "~/db";
import { eq, and, sql } from "drizzle-orm";
import { GameFormFields, readGameForm } from "~/components/GameFormFields";
import { gameNotesText, parseGameNotes, serializeGameNotes } from "~/utils/game-notes";
import { getTeamEvent, noticeFor, notifyFamilies, postScheduleNotice } from "~/utils/schedule.server";
import { recordChanges, snapshotOf } from "~/utils/event-changes.server";
import { changeSentence } from "~/utils/event-changes";
import { getParentUserIds } from "~/utils/family.server";
import { usersWithPush } from "~/utils/messages.server";
import { NotifyChangeBox } from "~/components/NotifyChangeBox";
import { formatGameDateTime } from "~/utils/dates";
import { Alert, Card, Page, PageHeader, buttonClass } from "~/components/ui";
import { teamIdFromCode } from "~/utils/team-access.server";
import { parseId } from "~/utils/ids";
import { teamPath } from "~/utils/team-path";
import { checkGameTournament, tournamentChoices } from "~/utils/tournaments.server";
import { todayISO } from "~/utils/dates";

async function loadGame(request: Request, params: Route.LoaderArgs["params"]) {
  const user = await getUser(request);
  const teamId = (await teamIdFromCode(params.teamCode));
  const gameId = parseId(params.gameId) ?? ""; // Not an id: matches nothing, so 404s below
  const { team } = await requireTeamAccess(teamId, user.id);

  const [game] = await db
    .select()
    .from(games)
    .where(and(eq(games.id, gameId), eq(games.teamId, teamId)))
    .limit(1);

  if (!game) {
    throw new Response("Game not found", { status: 404 });
  }

  return { user, team, game };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { team, game } = await loadGame(request, params);
  // Who a change notification would reach: parents on the app with notifications on
  const parents = await getParentUserIds(team.id);
  const withPush = (await usersWithPush(parents)).size;
  return data({
    team,
    game,
    notesText: gameNotesText(game.notes),
    tournaments: await tournamentChoices(team.id, todayISO(), game.tournamentId),
    reach: { parents: parents.length, withPush },
  });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { user, team, game } = await loadGame(request, params);
  const formData = await request.formData();
  const parsed = readGameForm(formData);

  if ("error" in parsed) {
    return data({ error: parsed.error }, { status: 400 });
  }
  const inTournament = await checkGameTournament(team.id, formData.get("tournamentId"), parsed.values.gameDate);
  if ("error" in inTournament) return data({ error: inTournament.error }, { status: 400 });

  const before = await getTeamEvent(team.id, "game", game.id);

  // Keep the lineup planner's saved formations; only the text is from the form
  await db
    .update(games)
    .set({
      ...parsed.values,
      tournamentId: inTournament.tournamentId,
      notes: serializeGameNotes({ ...parseGameNotes(game.notes), text: parsed.notesText }),
      updatedAt: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(games.id, game.id));

  // Families hear about it only when staff ticked Notify families
  const after = await getTeamEvent(team.id, "game", game.id);
  if (formData.get("notifyFamilies") === "1" && before && after && !after.cancelled) {
    const was = snapshotOf(before);
    const now = snapshotOf(after);
    const sentence = changeSentence(was, now, "game");
    if (sentence) await recordChanges(team.id, "game", [{ eventId: game.id, before: was }], user.id);
    const title = `${sentence ? "Game changed" : "Game updated"}: vs ${parsed.values.opponent}`;
    const summary = `${formatGameDateTime(after.date, after.time)}${after.location ? ` at ${after.location}` : ""}.`;
    await notifyFamilies(team.id, {
      title,
      body: sentence ?? `${summary} Tap for the details.`,
      tag: `game-${game.id}`,
    }, [parsed.values.gameDate]);
    await postScheduleNotice(team.id, user, sentence ?? summary, noticeFor("changed", after, { before: was }));
  }

  return redirect(`${teamPath(team)}/games`);
}

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Edit game - BenchTalk" },
    { name: "description", content: "Edit a scheduled game" },
  ];
}

export default function EditGame({ loaderData, actionData }: Route.ComponentProps) {
  const { team, game, notesText, tournaments, reach } = loaderData;
  const error = actionData?.error;
  const gamesUrl = `${teamPath(team)}/games`;

  return (
    <Page width="narrow">
      <PageHeader back={{ to: gamesUrl, label: "Schedule" }} title="Edit game" description={`vs ${game.opponent}`} />

      {error && <Alert className="mb-6">{error}</Alert>}

      <Card>
        <Form method="post" className="space-y-6 p-5 sm:p-6">
          <GameFormFields
            tournaments={tournaments}
            arriveDefault={team.gameArriveMinutes}
            defaults={{
              tournamentId: game.tournamentId,
              opponent: game.opponent,
              gameDate: game.gameDate,
              gameTime: game.gameTime,
              field: game.field,
              homeAway: game.homeAway,
              notesText,
              familyNotes: game.familyNotes,
              arriveMinutes: game.arriveMinutes,
            }}
          />

          {game.status !== "cancelled" && <NotifyChangeBox reach={reach} />}

          <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-end">
            <Link to={gamesUrl} className={buttonClass({ variant: "secondary", size: "lg" })}>
              Cancel
            </Link>
            <button type="submit" className={buttonClass({ size: "lg" })}>
              Save changes
            </button>
          </div>
        </Form>
      </Card>
    </Page>
  );
}
