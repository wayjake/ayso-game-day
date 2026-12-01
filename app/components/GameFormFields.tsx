import { useTeamWords } from "~/hooks/useTeamWords";
import { AirplaneTilt, House } from "@phosphor-icons/react";
import { GameDatePicker, GameTimePicker } from "~/components/GameDateTimePickers";
import { hintClass, inputClass, labelClass } from "~/components/ui";
import { tournamentDates } from "~/utils/tournaments";
import { readEventArrive } from "~/utils/arrival";
import { ArriveSelect } from "~/components/ArriveSelect";

// The fields shared by the new-game and edit-game forms

export type GameFormDefaults = {
  opponent?: string | null;
  gameDate?: string;
  gameTime?: string | null;
  field?: string | null;
  homeAway?: "home" | "away" | null;
  notesText?: string;
  familyNotes?: string | null;
  arriveMinutes?: number | null; // stored value: null = team default, 0 = none
  tournamentId?: string | null;
};

export const FAMILY_NOTES_MAX = 1000;

export type TournamentChoice = { id: string; name: string; startDate: string; endDate: string };

type GameFormValues = {
  opponent: string;
  gameDate: string;
  gameTime: string | null;
  field: string | null;
  homeAway: "home" | "away";
  familyNotes: string | null;
  arriveMinutes: number | null;
};

// Reads and validates the fields for an action. Notes come back separately
// because they're merged into the JSON in games.notes (see game-notes.ts).
export function readGameForm(
  formData: FormData
): { error: string } | { values: GameFormValues; notesText: string } {
  const text = (key: string) => ((formData.get(key) as string | null) ?? "").trim();
  const opponent = text("opponent");
  const gameDate = text("gameDate");
  const gameTime = text("gameTime");
  const homeAway = text("homeAway");

  if (!opponent) return { error: "Opponent is required" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(gameDate)) return { error: "Game date is required" };
  if (gameTime && !/^\d{2}:\d{2}$/.test(gameTime)) return { error: "Game time must look like 09:30" };
  if (homeAway !== "home" && homeAway !== "away") return { error: "Home/Away selection is required" };
  const arriveMinutes = readEventArrive(formData.get("arriveMinutes"));
  if (arriveMinutes === undefined) return { error: "Pick when to arrive" };

  return {
    values: {
      opponent,
      gameDate,
      gameTime: gameTime || null,
      field: text("field") || null,
      homeAway,
      familyNotes: text("familyNotes").slice(0, FAMILY_NOTES_MAX) || null,
      arriveMinutes,
    },
    notesText: text("notes"),
  };
}

const Required = () => (
  <span className="text-danger" aria-hidden="true">
    *
  </span>
);

const Optional = () => <span className="font-normal text-subtle">(optional)</span>;

const choiceClass =
  "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg border border-field bg-surface px-3 py-2.5 text-sm font-medium transition hover:bg-surface-2 has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-primary-ink has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30";

export function GameFormFields({
  defaults = {},
  tournaments = [],
  arriveDefault,
}: {
  defaults?: GameFormDefaults;
  tournaments?: TournamentChoice[];
  arriveDefault: number | null; // the team's default for games
}) {
  const w = useTeamWords();
  return (
    <>
      {tournaments.length > 0 && (
        <div>
          <label htmlFor="tournamentId" className={labelClass}>
            Tournament <Optional />
          </label>
          <select id="tournamentId" name="tournamentId" defaultValue={defaults.tournamentId ?? ""} className={inputClass}>
            <option value="">Not part of a tournament</option>
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({tournamentDates(t)})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Opponent */}
      <div>
        <label htmlFor="opponent" className={labelClass}>
          Opponent <Required />
        </label>
        <input
          id="opponent"
          name="opponent"
          type="text"
          required
          defaultValue={defaults.opponent ?? ""}
          className={inputClass}
          placeholder="e.g. Eagles, Lions, Sharks"
        />
      </div>

      {/* Game date and time */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-4">
        <div>
          <label htmlFor="gameDate" className={labelClass}>
            Game date <Required />
          </label>
          <GameDatePicker id="gameDate" name="gameDate" required defaultValue={defaults.gameDate ?? ""} />
        </div>

        <div>
          <label htmlFor="gameTime" className={labelClass}>
            Game time <Optional />
          </label>
          <GameTimePicker id="gameTime" name="gameTime" defaultValue={defaults.gameTime ?? ""} />
        </div>
      </div>

      <ArriveSelect kind="game" teamDefault={arriveDefault} current={defaults.arriveMinutes} />

      {/* Home/Away */}
      <fieldset>
        <legend className={labelClass}>
          Home or away <Required />
        </legend>
        <div className="grid grid-cols-2 gap-3">
          <label className={choiceClass}>
            <input
              type="radio"
              name="homeAway"
              value="home"
              required
              defaultChecked={defaults.homeAway === "home"}
              className="h-4 w-4 accent-primary"
            />
            <House size={18} />
            Home
          </label>
          <label className={choiceClass}>
            <input
              type="radio"
              name="homeAway"
              value="away"
              required
              defaultChecked={defaults.homeAway === "away"}
              className="h-4 w-4 accent-primary"
            />
            <AirplaneTilt size={18} />
            Away
          </label>
        </div>
      </fieldset>

      {/* Field */}
      <div>
        <label htmlFor="field" className={labelClass}>
          Field or location <Optional />
        </label>
        <input
          id="field"
          name="field"
          type="text"
          defaultValue={defaults.field ?? ""}
          className={inputClass}
          placeholder="e.g. Field 1, Central Park, away team's field"
        />
      </div>

      {/* What families see, then the coach's own (games.notes, never shown to families) */}
      <div>
        <label htmlFor="familyNotes" className={labelClass}>
          Notes for {w.families} <Optional />
        </label>
        <textarea
          id="familyNotes"
          name="familyNotes"
          rows={3}
          maxLength={FAMILY_NOTES_MAX}
          defaultValue={defaults.familyNotes ?? ""}
          className={inputClass}
          placeholder="e.g. Wear the white jerseys, bring extra water"
          aria-describedby="familyNotes-hint"
        />
        <p id="familyNotes-hint" className={hintClass}>
          Shown on {w.families}' schedules and in synced calendars.
        </p>
      </div>

      <div>
        <label htmlFor="notes" className={labelClass}>
          Coach notes <Optional />
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          defaultValue={defaults.notesText ?? ""}
          className={inputClass}
          placeholder="e.g. Ricardo leaves at halftime, try Mia in goal"
          aria-describedby="notes-hint"
        />
        <p id="notes-hint" className={hintClass}>
          Only the team staff see these.
        </p>
      </div>
    </>
  );
}
