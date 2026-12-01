import { CaretDown } from "@phosphor-icons/react";
import { hintClass, inputClass, labelClass } from "~/components/ui";
import { TEAM_KIND_CHOICES, ageGroupLabel, type TeamKind } from "~/utils/team-words";

// What starting a team asks, shared by signup (steps 2 and 3) and New team
// (docs/roadmap.md, Phase 2). The kind decides the rest: youth teams have an
// age group and optional league details, adult teams a division.

const optional = <span className="font-normal text-subtle">(optional)</span>;

export function TeamKindPicker({
  value,
  onChange,
  legend = "What kind of team?",
  hint,
}: {
  value: TeamKind | null;
  onChange: (kind: TeamKind) => void;
  legend?: string;
  hint?: string;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-base font-semibold">{legend}</legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TEAM_KIND_CHOICES.map((choice) => (
          <label
            key={choice.kind}
            className="flex cursor-pointer items-start gap-3 rounded-xl p-4 ring-1 ring-line transition hover:bg-surface-2 has-[:checked]:bg-primary-soft has-[:checked]:ring-2 has-[:checked]:ring-primary"
          >
            <input
              type="radio"
              name="kind"
              value={choice.kind}
              required
              checked={value === choice.kind}
              onChange={() => onChange(choice.kind)}
              className="mt-0.5"
            />
            <span>
              <span className="block font-semibold text-ink">{choice.label}</span>
              <span className="mt-0.5 block text-sm text-muted">{choice.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {hint && <p className={hintClass}>{hint}</p>}
    </fieldset>
  );
}

export function TeamDetailsFields({
  kind,
  defaultName,
  defaultFormat,
}: {
  kind: TeamKind | null;
  defaultName?: string;
  defaultFormat?: string;
}) {
  const adult = kind === "adult";
  const year = new Date().getFullYear();
  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="teamName" className={labelClass}>
          Team name
        </label>
        <input
          id="teamName"
          name="teamName"
          type="text"
          required
          defaultValue={defaultName}
          className={inputClass}
          placeholder={adult ? "Thursday Old Boys" : "U12 Spartans"}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="format" className={labelClass}>
            Game format
          </label>
          <select
            id="format"
            name="format"
            required
            defaultValue={defaultFormat && ["7v7", "9v9", "11v11"].includes(defaultFormat) ? defaultFormat : ""}
            className={inputClass}
          >
            <option value="">Select format</option>
            <option value="7v7">7v7</option>
            <option value="9v9">9v9</option>
            <option value="11v11">11v11</option>
          </select>
        </div>

        <div>
          <label htmlFor="ageGroup" className={labelClass}>
            {ageGroupLabel(kind)} {optional}
          </label>
          <input
            id="ageGroup"
            name="ageGroup"
            type="text"
            className={inputClass}
            placeholder={adult ? "Over 30, Div 2" : "U12"}
          />
        </div>
      </div>

      <div>
        <label htmlFor="season" className={labelClass}>
          Season {optional}
        </label>
        <input id="season" name="season" type="text" className={inputClass} placeholder={`Fall ${year}`} />
        <p className={hintClass}>Leave it blank for "{year} Season".</p>
      </div>

      {!adult && (
        <details className="group rounded-xl ring-1 ring-line">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
            <span>
              League details {optional}
            </span>
            <CaretDown size={16} className="text-muted transition group-open:rotate-180" />
          </summary>
          <div className="grid grid-cols-1 gap-5 border-t border-line p-4 sm:grid-cols-2">
            <div>
              <label htmlFor="region" className={labelClass}>
                League region
              </label>
              <input id="region" name="region" type="text" className={inputClass} placeholder="Region 678" />
            </div>
            <div>
              <label htmlFor="teamNumber" className={labelClass}>
                Team number
              </label>
              <input id="teamNumber" name="teamNumber" type="text" className={inputClass} placeholder="4" />
              <p className={hintClass}>Printed on game cards</p>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}
