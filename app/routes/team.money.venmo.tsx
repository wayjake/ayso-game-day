import type { Route } from "./+types/team.money.venmo";
import { redirect } from "react-router";
import { getUser } from "~/utils/auth.server";
import { requireTeamAccess, teamIdFromCode } from "~/utils/team-access.server";
import { teamPath } from "~/utils/team-path";
import { teamPayAccounts } from "~/utils/payment-accounts.server";

// The old Venmo setup page's address: now each account has its own page
export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await getUser(request);
  const { team } = await requireTeamAccess(await teamIdFromCode(params.teamCode), user.id);
  const venmo = (await teamPayAccounts(team.id)).find((a) => a.provider === "venmo");
  return redirect(teamPath(team.code, venmo ? `finances/accounts/${venmo.id}` : "finances"));
}
