import { useTeamWords } from "~/hooks/useTeamWords";
// "Notify families" on the edit-game and edit-practice forms. Off unless
// ticked, so fixing a typo tells nobody. Ticked, it sends a push, posts the
// same notice in the team chat from whoever saved it, and a
// changed date, time, place or arrival time shows on families' schedules with
// the old one crossed out next to the new one (utils/event-changes.ts).

export function NotifyChangeBox({ reach }: { reach: { parents: number; withPush: number } }) {
  const missing = reach.parents - reach.withPush;
  const w = useTeamWords();
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 ring-line transition has-[:checked]:bg-primary-soft has-[:checked]:ring-primary">
      <input type="checkbox" name="notifyFamilies" value="1" className="mt-0.5" />
      <span className="min-w-0">
        <span className="block text-sm font-semibold">Notify {w.families} about this change</span>
        <span className="block text-sm text-muted">
          Posts it in the team chat
          {reach.withPush === 0
            ? `. No ${w.parents} have notifications on yet.`
            : ` and sends a notification to ${reach.withPush} ${reach.withPush === 1 ? w.parent : w.parents}.${missing > 0 ? ` ${missing} without notifications on will see it in the chat and on their schedule.` : ""}`}{" "}
          A new date, time, place or arrival time shows on their schedule with the old one crossed out. Leave it off for small
          fixes.
        </span>
      </span>
    </label>
  );
}
