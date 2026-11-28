import type { Route } from "./+types/guest-ended";
import { Form, Link, data, redirect } from "react-router";
import { getUser } from "~/utils/auth.server";
import { endedGuestTeams, getKids } from "~/utils/family.server";
import { db, teams } from "~/db";
import { canAccessTeam } from "~/utils/team-access.server";
import { formatGameDate } from "~/utils/dates";
import { AppMark } from "~/components/AppMark";
import { Button, Card, buttonClass } from "~/components/ui";
import { SoccerBall } from "@phosphor-icons/react";

// Where a guest family lands once every kid of theirs is past their last day
// (guests.ts): the team is gone from their app, so say so instead of showing
// an empty one.

export function meta({}: Route.MetaArgs) {
  return [{ title: "Thanks for playing - BenchTalk" }, { name: "robots", content: "noindex" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getUser(request);
  if ((await getKids(user.id)).length > 0) throw redirect("/family");
  const ended = await endedGuestTeams(user.id);
  const coaches = (await db.select({ id: teams.id }).from(teams).where(canAccessTeam(user.id)).limit(1)).length > 0;
  if (ended.length === 0) throw redirect("/dashboard");
  return data({ ended, coaches });
}

export default function GuestEnded({ loaderData }: Route.ComponentProps) {
  const { ended, coaches } = loaderData;
  const names = ended.map((t) => t.teamName);
  const teamWords = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  const lastDay = ended.length === 1 ? formatGameDate(ended[0].lastDay, { weekday: "long", month: "long", day: "numeric" }) : null;

  return (
    <main className="canvas-top flex min-h-dvh items-center justify-center bg-canvas px-safe py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <AppMark />
        </div>
        <Card className="p-6 text-center sm:p-8">
          <SoccerBall size={36} className="mx-auto mb-3 text-primary" />
          <h1 className="text-lg font-semibold">Thanks for playing!</h1>
          <p className="mt-2 text-sm text-muted">
            Your time as a guest with {teamWords} {lastDay ? `ended ${lastDay}` : "has ended"}, so its schedule and messages aren't in your app any more.
          </p>
          <p className="mt-2 text-sm text-muted">If the coach brings you back, it'll all be here again.</p>
          <div className="mt-6 flex flex-col gap-2">
            {coaches && (
              <Link to="/dashboard" className={buttonClass({ variant: "primary" })}>
                Go to your teams
              </Link>
            )}
            <Form action="/user/logout" method="post">
              <Button type="submit" variant="secondary" className="w-full">
                Log out
              </Button>
            </Form>
          </div>
        </Card>
      </div>
    </main>
  );
}
