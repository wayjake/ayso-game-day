import type { Route } from "./+types/clubs";
import { Form, Link, data, useNavigation } from "react-router";
import { CheckCircle } from "@phosphor-icons/react";
import { Alert, Button, Card, cx, hintClass, inputClass, labelClass } from "~/components/ui";
import { AGE_KINDS, HONEYPOT, LONG_MAX, ORG_TYPES, SHORT_MAX, TEAM_COUNTS, isSpam, readLeadForm, type LeadFields } from "~/utils/leads";
import { saveLead } from "~/utils/leads.server";

// Leagues and clubs tell us about themselves (docs/roadmap.md, Phase 1).
// Each lead goes to the lead outbox and is emailed to the admins.

export function meta({}: Route.MetaArgs) {
  return [
    { title: "BenchTalk for leagues and clubs" },
    { name: "description", content: "One place for every team's schedule, messages and money. Tell us about your league or club." },
  ];
}

type ActionData = { sent: true } | { sent: false; error: string; field?: keyof LeadFields };

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  // A bot that filled the hidden field gets the same thank-you, and nothing is saved
  if (isSpam(form)) return data<ActionData>({ sent: true });

  const read = readLeadForm(form);
  if ("error" in read) return data<ActionData>({ sent: false, error: read.error, field: read.field }, { status: 400 });

  const saved = await saveLead(request, read.values);
  if (!saved.ok) return data<ActionData>({ sent: false, error: saved.error }, { status: 429 });
  return data<ActionData>({ sent: true });
}

export default function Clubs({ actionData }: Route.ComponentProps) {
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const result = actionData as ActionData | undefined;

  if (result?.sent) {
    return (
      <div>
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <CheckCircle size={24} />
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Thanks. We'll email you soon.</h1>
        <p className="mt-2 text-muted">
          We read every one of these ourselves. If you coach a team in the meantime, you can start it free today.
        </p>
        <Link to="/user/signup" className="mt-6 inline-flex text-sm font-semibold text-primary hover:underline">
          Start a team free
        </Link>
      </div>
    );
  }

  const invalid = (field: keyof LeadFields) => (result && !result.sent && result.field === field ? true : undefined);

  return (
    <>
      <div className="mb-6">
        <p className="text-sm font-semibold text-coral-ink">For leagues and clubs</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">Running a league or club?</h1>
        <p className="mt-2 text-muted">
          One place for every team's schedule, messages and money. We're working with a few clubs now. Tell us about yours.
        </p>
      </div>

      {result && !result.sent && <Alert className="mb-4">{result.error}</Alert>}

      <Card>
        <Form method="post" className="space-y-5 p-6 sm:p-8">
          {/* Hidden from people; bots fill it in */}
          <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label htmlFor={HONEYPOT}>Leave this empty</label>
            <input id={HONEYPOT} name={HONEYPOT} type="text" tabIndex={-1} autoComplete="off" />
          </div>

          <fieldset className="space-y-4">
            <legend className="sr-only">You</legend>
            <p className="text-sm font-semibold text-muted">You</p>
            <Field id="name" label="Your name" invalid={invalid("name")} autoComplete="name" required />
            <Field id="email" label="Email" type="email" invalid={invalid("email")} autoComplete="email" required />
            <Field id="phone" label="Phone" type="tel" autoComplete="tel" optional />
            <Field id="role" label="Your role" placeholder="Registrar, board member, director…" invalid={invalid("role")} required />
          </fieldset>

          <fieldset className="space-y-4 border-t border-line pt-5">
            <legend className="sr-only">Your organization</legend>
            <p className="text-sm font-semibold text-muted">Your organization</p>
            <Field id="orgName" label="Name" invalid={invalid("orgName")} autoComplete="organization" required />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select id="orgType" label="What it is" invalid={invalid("orgType")} options={ORG_TYPES.map((t) => [t.value, t.label])} />
              <Select id="teamCount" label="How many teams" invalid={invalid("teamCount")} options={TEAM_COUNTS.map((c) => [c, c])} />
            </div>
            <div role="radiogroup" aria-labelledby="ages-label" aria-invalid={invalid("ages")}>
              <p id="ages-label" className={labelClass}>Youth or adult teams</p>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                {AGE_KINDS.map((a) => (
                  <label key={a.value} className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="radio" name="ages" value={a.value} required />
                    {a.label}
                  </label>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <Field id="city" label="City" invalid={invalid("city")} autoComplete="address-level2" required />
              <Field id="state" label="State" invalid={invalid("state")} autoComplete="address-level1" required />
            </div>
            <Field id="nextSeason" label="When your next season starts" placeholder="August, spring 2027…" invalid={invalid("nextSeason")} required />
            <Field id="currentTool" label="What you use now" placeholder="TeamSnap, spreadsheets, a group text…" optional />
            <div>
              <label htmlFor="notes" className={labelClass}>
                Anything else <span className="font-normal text-muted">(optional)</span>
              </label>
              <textarea id="notes" name="notes" rows={4} maxLength={LONG_MAX} className={inputClass} />
            </div>
          </fieldset>

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Sending…" : "Tell us about it"}
          </Button>
          <p className={cx(hintClass, "text-center")}>We'll only use this to reply to you.</p>
        </Form>
      </Card>

      <p className="mt-6 text-center text-sm text-muted">
        Coaching one team?{" "}
        <Link to="/user/signup" className="font-semibold text-primary hover:underline">
          Start it free
        </Link>
      </p>
    </>
  );
}

function Field({
  id,
  label,
  optional = false,
  invalid,
  ...props
}: { id: string; label: string; optional?: boolean; invalid?: boolean } & React.ComponentProps<"input">) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label} {optional && <span className="font-normal text-muted">(optional)</span>}
      </label>
      <input id={id} name={id} maxLength={SHORT_MAX} aria-invalid={invalid} className={inputClass} {...props} />
    </div>
  );
}

function Select({ id, label, options, invalid }: { id: string; label: string; options: [string, string][]; invalid?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <select id={id} name={id} required defaultValue="" aria-invalid={invalid} className={inputClass}>
        <option value="" disabled>
          Pick one
        </option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
