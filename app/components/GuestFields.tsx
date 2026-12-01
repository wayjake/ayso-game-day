import { useState } from "react";
import { GameDatePicker } from "~/components/GameDateTimePickers";
import { hintClass, labelClass } from "~/components/ui";
import { useTeamKind } from "~/hooks/useTeamWords";

// "Guest player" on the add and edit player forms: a player who's with the
// team only until a last day (guests.ts). Posts `guest` ("1" when ticked) and
// `guestUntil`; read them back with readGuestFields.
export function GuestFields({ defaultGuestUntil, suggested }: { defaultGuestUntil: string | null; suggested: string }) {
  const [guest, setGuest] = useState(Boolean(defaultGuestUntil));
  const adult = useTeamKind() === "adult";

  return (
    <div className="rounded-xl bg-surface-2 p-4">
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" name="guest" value="1" checked={guest} onChange={(e) => setGuest(e.target.checked)} className="mt-0.5" />
        <span className="text-sm">
          <span className="block font-semibold">Guest player</span>
          <span className="block text-muted">
            {adult
              ? "With the team for a short time. They get every message and announcement, see the schedule only up to the last day, and lose the team after it."
              : "With the team for a short time. Their family gets every message and announcement, sees the schedule only up to the last day, and loses the team after it."}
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

// `key` reads one player's fields on a form with several (FamilyGuestFields)
export function readGuestFields(formData: FormData, key?: string) {
  const name = (field: string) => (key ? `${field}.${key}` : field);
  return { guest: formData.get(name("guest")) === "1", lastDay: String(formData.get(name("guestUntil")) ?? "") };
}

// The same choice for each player on the Add and Edit family page, one compact
// row per player. Guest is a player's, not a family's, so it changes for every
// family of that player. Posts guestShown, guest.<id> and guestUntil.<id>.
export function FamilyGuestFields({
  players,
  suggested,
}: {
  players: { id: string; name: string; guestUntil: string | null }[];
  suggested: string;
}) {
  if (players.length === 0) return null;
  return (
    <div className="rounded-xl bg-surface-2 p-4">
      <p className="text-sm font-semibold">Guest players</p>
      <p className="text-sm text-muted">
        Only with the team for a short time? Tick them and pick their last day. Their family sees the schedule up to that day and loses
        the team after it, and an invite sent now stops working then too.
      </p>
      <ul className="mt-3 space-y-1">
        {players.map((p) => (
          <FamilyGuestRow key={p.id} player={p} suggested={suggested} />
        ))}
      </ul>
    </div>
  );
}

function FamilyGuestRow({ player, suggested }: { player: { id: string; name: string; guestUntil: string | null }; suggested: string }) {
  const [guest, setGuest] = useState(Boolean(player.guestUntil));
  const dateId = `guestUntil-${player.id}`;
  return (
    <li>
      <input type="hidden" name="guestShown" value={player.id} />
      <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" name={`guest.${player.id}`} value="1" checked={guest} onChange={(e) => setGuest(e.target.checked)} />
        <span>
          <span className="font-medium">{player.name}</span>
          <span className="text-muted"> is a guest</span>
        </span>
      </label>
      {guest && (
        <div className="mb-2 pl-8">
          <label htmlFor={dateId} className={labelClass}>
            Last day
          </label>
          <div className="max-w-56">
            <GameDatePicker id={dateId} name={`guestUntil.${player.id}`} required defaultValue={player.guestUntil ?? suggested} />
          </div>
        </div>
      )}
    </li>
  );
}
