import type { Route } from "./+types/start";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowRight, Buildings, Clipboard, UsersThree } from "@phosphor-icons/react";

// Get started: one question, three doors (docs/roadmap.md, Phase 1).

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Get started - BenchTalk" },
    { name: "description", content: "Start a team, join your team, or bring BenchTalk to your league or club." },
  ];
}

export default function Start() {
  return (
    <>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Get started</h1>
        <p className="mt-1 text-muted">Which one sounds like you?</p>
      </div>

      <ul className="space-y-3">
        <Door
          to="/user/signup"
          icon={<Clipboard size={20} />}
          title="I coach or manage a team"
          detail="Set up your team, add your families and send your first message tonight. Free."
        />
        <Door
          to="/user/magic-link?from=start"
          icon={<UsersThree size={20} />}
          title="I'm a parent or player"
          detail="Your coach adds you to the team. Sign in with the email they have for you."
        />
        <Door
          to="/clubs"
          icon={<Buildings size={20} />}
          title="I run a league or club"
          detail="Every team's schedule, messages and money in one place. Tell us about yours."
        />
      </ul>

      <p className="mt-6 text-center text-sm text-muted">
        Already on BenchTalk?{" "}
        <Link to="/user/login" className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}

function Door({ to, icon, title, detail }: { to: string; icon: ReactNode; title: string; detail: string }) {
  return (
    <li>
      <Link
        to={to}
        className="group flex items-center gap-4 rounded-2xl bg-surface p-5 shadow-card ring-1 ring-line/70 transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">{title}</span>
          <span className="mt-0.5 block text-sm text-muted">{detail}</span>
        </span>
        <ArrowRight size={20} className="shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" />
      </Link>
    </li>
  );
}
