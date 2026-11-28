import { useFetcher } from "react-router";
import { Check, Question, X } from "@phosphor-icons/react";
import { cx } from "~/components/ui";
import { RSVP_LABELS, type RsvpStatus } from "~/utils/schedule";
import { haptic } from "~/utils/haptics";

// Going / Maybe / Can't go for one player and one event. Posts `_action=rsvp`
// to the current route and shows the new answer right away. The fetcher's key
// is fixed per player and event, so a parent can hide the buttons as soon as
// one is tapped and still read the answer in flight (`rsvpFetcherKey`).

export function rsvpFetcherKey(playerId: string, eventType: string, eventId: string) {
  return `rsvp:${playerId}:${eventType}:${eventId}`;
}

// The picked answer is filled: Going in success, Maybe and Can't go in ink. A family
// that can't make it did what was asked, so no is never danger (color-guide.md, Status)
const options: { status: RsvpStatus; icon: typeof Check; active: string }[] = [
  { status: "yes", icon: Check, active: "bg-success text-on-primary ring-success" },
  { status: "maybe", icon: Question, active: "bg-ink text-on-primary ring-ink" },
  { status: "no", icon: X, active: "bg-ink text-on-primary ring-ink" },
];

export function RsvpButtons({
  playerId,
  eventType,
  eventId,
  status,
  label,
  disabled,
  size = "md",
  onAnswer,
}: {
  playerId: string;
  eventType: "game" | "practice";
  eventId: string;
  status: RsvpStatus | null;
  label: string; // For screen readers: "Ricardo"
  disabled?: boolean;
  size?: "sm" | "md";
  onAnswer?: (status: RsvpStatus) => void;
}) {
  const fetcher = useFetcher({ key: rsvpFetcherKey(playerId, eventType, eventId) });
  const optimistic = fetcher.formData ? (fetcher.formData.get("status") as RsvpStatus) : status;

  return (
    <fetcher.Form method="post" className="contents">
      <input type="hidden" name="_action" value="rsvp" />
      <input type="hidden" name="playerId" value={playerId} />
      <input type="hidden" name="eventType" value={eventType} />
      <input type="hidden" name="eventId" value={eventId} />
      <div role="group" aria-label={`RSVP for ${label}`} className="grid grid-cols-3 gap-1.5">
        {options.map(({ status: value, icon: Icon, active }) => {
          const selected = optimistic === value;
          return (
            <button
              key={value}
              type="submit"
              name="status"
              value={value}
              disabled={disabled}
              aria-pressed={selected}
              onClick={(e) => {
                if (!selected) haptic();
                if (!onAnswer) return;
                // Submit here rather than through the form, so the caller can
                // hide these buttons straight after without dropping the answer
                e.preventDefault();
                fetcher.submit({ _action: "rsvp", playerId, eventType, eventId, status: value }, { method: "post" });
                onAnswer(value);
              }}
              className={cx(
                "flex items-center justify-center gap-1.5 rounded-lg font-semibold ring-1 transition active:scale-[0.96] disabled:opacity-50",
                size === "sm" ? "h-9 px-2 text-xs" : "h-11 px-2 text-sm",
                selected ? active : "bg-surface text-muted ring-line-strong hover:bg-surface-2 hover:text-ink"
              )}
            >
              <Icon size={size === "sm" ? 14 : 16} weight="bold" />
              {RSVP_LABELS[value]}
            </button>
          );
        })}
      </div>
    </fetcher.Form>
  );
}
