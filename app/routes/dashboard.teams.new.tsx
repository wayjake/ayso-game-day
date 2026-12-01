import type { Route } from "./+types/dashboard.teams.new";
import { Form, Link, data, redirect } from "react-router";
import { getUser } from "~/utils/auth.server";
import { useState } from "react";
import { Alert, Button, Card, Page, PageHeader, buttonClass } from "~/components/ui";
import { TeamDetailsFields, TeamKindPicker } from "~/components/TeamFields";
import { createTeam, parseFormat } from "~/utils/team-create.server";
import { parseTeamKind, type TeamKind } from "~/utils/team-words";
import { Lightbulb, Plus } from "@phosphor-icons/react";
import { teamPath } from "~/utils/team-path";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getUser(request);
  
  return data({
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
    },
  });
}

export async function action({ request }: Route.ActionArgs) {
  const user = await getUser(request);
  const formData = await request.formData();
  const text = (key: string) => ((formData.get(key) as string | null) ?? "").trim();

  const kind = parseTeamKind(formData.get("kind"));
  const teamName = text("teamName");
  const format = parseFormat(formData.get("format"));

  if (!kind) return data({ error: "Pick a youth team or an adult team" }, { status: 400 });
  if (!teamName) return data({ error: "Team name is required" }, { status: 400 });
  if (!format) return data({ error: "Game format is required" }, { status: 400 });

  try {
    const newTeam = await createTeam({
      name: teamName,
      coachId: user.id,
      format,
      kind,
      ageGroup: text("ageGroup"),
      season: text("season"),
      region: text("region"),
      teamNumber: text("teamNumber"),
    });
    return redirect(teamPath(newTeam));
  } catch (error) {
    console.error("Error creating team:", error);
    return data(
      { error: "Failed to create team. Please try again." },
      { status: 500 }
    );
  }
}

export function meta({}: Route.MetaArgs) {
  return [
    { title: "New team - BenchTalk" },
    { name: "description", content: "Create a new team" },
  ];
}

export default function NewTeam({ actionData }: Route.ComponentProps) {
  const error = actionData?.error;
  const [kind, setKind] = useState<TeamKind | null>(null);

  return (
    <Page width="narrow">
      <PageHeader
        back={{ to: "/dashboard/teams", label: "All teams" }}
        title="New team"
        description="Add a team to plan its games, roster, and rotations."
      />

      {error && <Alert className="mb-6">{error}</Alert>}

      <Card>
        <Form method="post" className="space-y-6 p-5 sm:p-6">
          <TeamKindPicker
            value={kind}
            onChange={setKind}
            legend="Who gets the app?"
            hint="You can change this in Settings until you add players."
          />

          <div className="border-t border-line pt-6">
            <TeamDetailsFields kind={kind} />
          </div>

          {/* Form actions */}
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
            <Link to="/dashboard/teams" className={buttonClass({ variant: "ghost" })}>
              Cancel
            </Link>
            <Button type="submit">
              <Plus size={18} weight="bold" />
              Create team
            </Button>
          </div>
        </Form>
      </Card>

      {/* Tips */}
      <div className="mt-6 flex gap-3 rounded-2xl bg-primary-soft p-5 text-primary-ink">
        <Lightbulb size={20} weight="fill" className="mt-0.5 shrink-0" />
        <div>
          <h2 className="text-sm font-semibold">Getting started</h2>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">
            <li>After creating your team, you can add players and schedule games.</li>
            <li>Use the roster tools to track player details and preferred positions.</li>
            <li>The lineup planner helps you build fair-play rotations for each game.</li>
          </ul>
        </div>
      </div>
    </Page>
  );
}
