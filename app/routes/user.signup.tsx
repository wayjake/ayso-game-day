import type { Route } from "./+types/user.signup";
import { Form, data, redirect, useNavigation, useSearchParams } from "react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getSession, commitSession } from "~/sessions.server";
import { createUser, getUser } from "~/utils/auth.server";
import { ArrowLeft, ArrowRight, Check } from "@phosphor-icons/react";
import { Alert, Button, Card, hintClass, inputClass, labelClass } from "~/components/ui";
import { TeamDetailsFields, TeamKindPicker } from "~/components/TeamFields";
import { parseFormat } from "~/utils/team-create.server";
import { parseTeamKind, type TeamKind } from "~/utils/team-words";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Sign up - BenchTalk" },
    { name: "description", content: "Create your BenchTalk account to schedule your season and message your families" },
  ];
}

// Signup is three steps on one form (docs/roadmap.md, Phase 2): you, your team's
// kind, then its details. Nothing is saved until the end. An error names the
// step that holds the field, so the page can reopen it.
type SignupStep = 1 | 2 | 3;

export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const text = (key: string) => ((formData.get(key) as string | null) ?? "").trim();
  const fail = (step: SignupStep, error: string) => data({ step, error }, { status: 400 });

  const name = text("name");
  const email = text("email");
  const password = (formData.get("password") as string | null) ?? "";
  const kind = parseTeamKind(formData.get("kind"));
  const teamName = text("teamName");
  const format = parseFormat(formData.get("format"));

  if (!name || !email || !password) return fail(1, "Please fill in your name, email and password");
  if (password.length < 8) return fail(1, "Password must be at least 8 characters");
  if (!kind) return fail(2, "Pick a youth team or an adult team");
  if (!teamName || !format) return fail(3, "Please fill in the team name and game format");

  try {
    const user = await createUser(email, password, {
      name,
      team: {
        name: teamName,
        format,
        kind,
        ageGroup: text("ageGroup"),
        season: text("season"),
        region: text("region"),
        teamNumber: text("teamNumber"),
      },
    });

    const session = await getSession(request.headers.get("Cookie"));
    session.set("userId", user.id);
    session.set("userEmail", user.email);
    session.set("userRole", user.role);
    session.flash("success", "Account created.");

    return redirect("/dashboard", {
      headers: {
        "Set-Cookie": await commitSession(session),
      },
    });
  } catch (error) {
    console.error("Signup error:", error);
    return fail(1, "That email may already have an account. Try signing in, or try again.");
  }
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = await getSession(request.headers.get("Cookie"));
  
  // If already logged in, redirect to dashboard
  if (session.has("userId")) {
    if (await getUser(request, false)) return redirect("/dashboard");
    // A session whose user can't be found (signed in before ids changed, or a
    // deleted account): sending it on to the dashboard would bounce straight back
    // here, so start fresh instead
    session.unset("userId");
    session.unset("userEmail");
    session.unset("userRole");
  }
  
  return data(
    { 
      error: session.get("error"),
      success: session.get("success")
    },
    {
      headers: {
        "Set-Cookie": await commitSession(session),
      },
    }
  );
}

const STEPS: { title: string; description: string }[] = [
  { title: "Create your account", description: "Set up your team and plan your first game in a few minutes." },
  { title: "Your team", description: "Who gets the app decides how BenchTalk works for your team." },
  { title: "Team details", description: "You can change these later in Settings." },
];

export default function Signup({ loaderData, actionData }: Route.ComponentProps) {
  const { success } = loaderData;
  // Hidden once the coach moves on, so it doesn't follow them to the next step
  const [errorShown, setErrorShown] = useState(true);
  const error = errorShown ? (actionData?.error ?? loaderData.error) : undefined;
  // The landing page's quick-start form passes these along
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState<SignupStep>(1);
  const [kind, setKind] = useState<TeamKind | null>(parseTeamKind(searchParams.get("kind")));
  const formRef = useRef<HTMLFormElement>(null);
  const stepRefs = [useRef<HTMLFieldSetElement>(null), useRef<HTMLFieldSetElement>(null), useRef<HTMLFieldSetElement>(null)];
  const headingRef = useRef<HTMLHeadingElement>(null);
  const navigation = useNavigation();
  const submitting = navigation.state !== "idle" && navigation.formMethod === "POST";

  // A server error reopens the step that holds the field
  useEffect(() => {
    if (actionData?.step) setStep(actionData.step);
    setErrorShown(true);
  }, [actionData]);

  // Move focus to the new step's heading, so screen readers hear it
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  // The steps' fields stay mounted, so the browser's own check would trip over a
  // hidden one. Check one step at a time instead, and show the first problem.
  const stepIsValid = (n: SignupStep) => {
    const fieldset = stepRefs[n - 1].current;
    if (!fieldset) return true;
    const invalid = Array.from(fieldset.elements).find(
      (el): el is HTMLInputElement | HTMLSelectElement => "checkValidity" in el && !(el as HTMLInputElement).checkValidity()
    );
    if (!invalid) return true;
    if (n !== step) setStep(n);
    // After the step is showing, so the browser can point at the field
    requestAnimationFrame(() => invalid.reportValidity());
    return false;
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (step < 3) {
      event.preventDefault();
      if (stepIsValid(step)) {
        setErrorShown(false);
        setStep((step + 1) as SignupStep);
      }
      return;
    }
    if (!stepIsValid(1) || !stepIsValid(2) || !stepIsValid(3)) event.preventDefault();
  };

  const current = STEPS[step - 1];

  return (
    <>
      <div className="mb-6">
        <p className="text-sm font-medium text-muted">Step {step} of 3</p>
        {/* Focused by code when the step changes, for screen readers; the global :focus-visible ring isn't wanted here */}
        <h1 ref={headingRef} tabIndex={-1} style={{ outline: "none" }} className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {current.title}
        </h1>
        <p className="mt-1 text-muted">{current.description}</p>
      </div>

      {/* Error/success messages */}
      {(error || success) && (
        <div className="mb-4 space-y-2">
          {error && <Alert>{error}</Alert>}
          {success && <Alert tone="success">{success}</Alert>}
        </div>
      )}

      <Card>
        <Form method="post" noValidate ref={formRef} onSubmit={onSubmit}>
          {/* Step 1: you */}
          <fieldset ref={stepRefs[0]} hidden={step !== 1} className="min-w-0 space-y-5 p-6 sm:p-8">
            <legend className="sr-only">About you</legend>
            <div>
              <label htmlFor="name" className={labelClass}>
                Your name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                required
                autoComplete="name"
                className={inputClass}
                placeholder="Alex Morgan"
              />
              <p className={hintClass}>Printed as the coach's name on game cards</p>
            </div>

            <div>
              <label htmlFor="email" className={labelClass}>
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                defaultValue={searchParams.get("email") ?? undefined}
                className={inputClass}
                placeholder="coach@club.org"
              />
            </div>

            <div>
              <label htmlFor="password" className={labelClass}>
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                className={inputClass}
                placeholder="••••••••"
              />
              <p className={hintClass}>At least 8 characters</p>
            </div>
          </fieldset>

          {/* Step 2: youth or adult */}
          <fieldset ref={stepRefs[1]} hidden={step !== 2} className="min-w-0 p-6 sm:p-8">
            <legend className="sr-only">Your team</legend>
            <TeamKindPicker
              value={kind}
              onChange={setKind}
              legend="Who gets the app?"
              hint="You can change this in Settings until you add players."
            />
          </fieldset>

          {/* Step 3: the team */}
          <fieldset ref={stepRefs[2]} hidden={step !== 3} className="min-w-0 space-y-5 p-6 sm:p-8">
            <legend className="sr-only">Team details</legend>
            <TeamDetailsFields
              kind={kind}
              defaultName={searchParams.get("teamName") ?? undefined}
              defaultFormat={searchParams.get("format") ?? undefined}
            />

            {/* Terms */}
            <label htmlFor="terms" className="flex items-start gap-2.5 text-sm text-muted">
              <input id="terms" name="terms" type="checkbox" required className="mt-0.5 shrink-0" />
              I agree to the Terms of Service and Privacy Policy
            </label>
          </fieldset>

          <div className="flex flex-col-reverse gap-2 border-t border-line p-6 sm:flex-row sm:justify-between sm:p-8">
            {step > 1 ? (
              <Button type="button" variant="ghost" onClick={() => setStep((step - 1) as SignupStep)}>
                <ArrowLeft size={18} />
                Back
              </Button>
            ) : (
              <span className="hidden sm:block" />
            )}
            <Button type="submit" size="lg" disabled={submitting} className="sm:min-w-44">
              {step < 3 ? (
                <>
                  Continue
                  <ArrowRight size={18} />
                </>
              ) : submitting ? (
                "Creating account…"
              ) : (
                "Create account"
              )}
            </Button>
          </div>
        </Form>
      </Card>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <a href="/user/login" className="font-semibold text-primary hover:underline">
          Sign in
        </a>
      </p>

      {/* Benefits */}
      <ul className="mt-8 space-y-3 border-t border-line pt-6">
        {[
          { title: "Free for coaches", detail: "Schedule, messages and game day, no credit card" },
          { title: "Every family in the loop", detail: "On the app or by email, replies land in one place" },
          { title: "AI only if you want it", detail: "Pay-as-you-go credits, no subscription" },
        ].map((benefit) => (
          <li key={benefit.title} className="flex items-start gap-3">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
              <Check size={12} weight="bold" />
            </span>
            <div>
              <p className="text-sm font-medium">{benefit.title}</p>
              <p className="text-xs text-muted">{benefit.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
