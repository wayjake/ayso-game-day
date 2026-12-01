import { useTeamWords } from "~/hooks/useTeamWords";
import { hintClass, inputClass, labelClass } from "~/components/ui";
import { eventArriveOptions } from "~/utils/arrival";

// How early families should arrive for one game or practice. Starts on the
// event's stored choice, never the resolved time, so an event that follows the
// team's default keeps following it when the form is saved for another reason.

export function ArriveSelect({
  teamDefault,
  current,
  kind,
}: {
  teamDefault: number | null;
  current: number | null | undefined; // the event's own arriveMinutes: null = team default, 0 = none
  kind: "game" | "practice";
}) {
  const value = current === null || current === undefined ? "" : String(current);
  const w = useTeamWords();
  return (
    <div>
      <label htmlFor="arriveMinutes" className={labelClass}>
        Arrive
      </label>
      <select id="arriveMinutes" name="arriveMinutes" defaultValue={value} className={inputClass} aria-describedby="arriveMinutes-hint">
        {eventArriveOptions(teamDefault, current ?? null).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <p id="arriveMinutes-hint" className={hintClass}>
        How long before {kind === "game" ? "kickoff" : "practice"} {w.families} should get there. They see the time on their schedule, and
        synced calendars get an Arrive event before it. The team default is in Settings.
      </p>
    </div>
  );
}
