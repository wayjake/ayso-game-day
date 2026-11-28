import { useState } from "react";
import { GameDatePicker } from "~/components/GameDateTimePickers";
import { hintClass, labelClass } from "~/components/ui";

// "Guest player" on the add and edit player forms: a player who's with the
// team only until a last day (guests.ts). Posts `guest` ("1" when ticked) and
// `guestUntil`; read them back with readGuestFields.
export function GuestFields({ defaultGuestUntil, suggested }: { defaultGuestUntil: string | null; suggested: string }) {
  const [guest, setGuest] = useState(Boolean(defaultGuestUntil));

  return (
    <div className="rounded-xl bg-surface-2 p-4">
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" name="guest" value="1" checked={guest} onChange={(e) => setGuest(e.target.checked)} className="mt-0.5" />
        <span className="text-sm">
          <span className="block font-semibold">Guest player</span>
          <span className="block text-muted">
            With the team for a short time. Their family gets every message and announcement, sees the schedule only up to the last day, and
            loses the team after it.
          </span>
        </span>
      </label>
      {guest && (
        <div className="mt-4 pl-8">
          <label htmlFor="guestUntil" className={labelClass}>
            Last day
          </label>
          <div className="max-w-56">
            <GameDatePicker id="guestUntil" name="guestUntil" required defaultValue={defaultGuestUntil ?? suggested} />
          </div>
          <p className={hintClass}>The last day counts. After it, they move to Past guests on the roster. You can change it any time.</p>
        </div>
      )}
    </div>
  );
}

export function readGuestFields(formData: FormData) {
  return { guest: formData.get("guest") === "1", lastDay: String(formData.get("guestUntil") ?? "") };
}
