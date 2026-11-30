import { hintClass, inputClass, labelClass } from "~/components/ui";
import type { AdultContactsField, AdultContactsForm } from "~/utils/player-contacts";

// Add player and Edit player on an adult team: the player's own email and phone
// (their `self` contact, which is how they sign in) and one emergency contact.
// Nothing for parents: on an adult team the player gets the app themselves.
// Read back with readAdultContactsForm (utils/player-contacts.ts).
export function AdultPlayerFields({
  defaults,
  invalid,
}: {
  defaults?: Partial<AdultContactsForm>;
  invalid?: AdultContactsField | null;
}) {
  const field = (
    id: AdultContactsField,
    label: string,
    props: { type?: string; autoComplete?: string; placeholder?: string } = {},
  ) => (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label} <span className="font-normal text-subtle">(optional)</span>
      </label>
      <input
        id={id}
        name={id}
        type={props.type ?? "text"}
        autoComplete={props.autoComplete ?? "off"}
        placeholder={props.placeholder}
        defaultValue={defaults?.[id] ?? ""}
        aria-invalid={invalid === id || undefined}
        className={inputClass}
      />
    </div>
  );

  return (
    <>
      <fieldset className="space-y-4">
        <legend className="sr-only">Contact</legend>
        <div>
          {field("email", "Their email", { type: "email", placeholder: "e.g. alex@example.com" })}
          <p className={hintClass}>
            They sign in with this email to see the schedule, answer RSVPs, message you and pay. Each player needs their own.
          </p>
        </div>
        <div className="max-w-56">{field("phone", "Phone", { type: "tel" })}</div>
      </fieldset>

      <fieldset className="space-y-4 rounded-xl bg-surface-2 p-4">
        <legend className="sr-only">Emergency contact</legend>
        <div>
          <p className="text-sm font-semibold">Emergency contact</p>
          <p className="text-sm text-muted">Someone to call if they're hurt. They don't get the app or any messages.</p>
        </div>
        {field("emergencyName", "Name")}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {field("emergencyPhone", "Phone", { type: "tel" })}
          {field("emergencyEmail", "Email", { type: "email" })}
        </div>
      </fieldset>
    </>
  );
}
