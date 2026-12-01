// Which state a coach invite link is in. Pure, so the rules are unit tested.
//
// "replaced" is a revoked or expired link that a newer pending invite for the
// same email and team has taken over: the page should send the person to the
// latest email, not tell them to ask the coach again.

export type CoachInviteState = "pending" | "accepted" | "revoked" | "expired" | "replaced";

export function coachInviteState({
  status,
  expiresAt,
  now,
  hasNewer,
}: {
  status: "pending" | "accepted" | "revoked";
  expiresAt: string;
  now: number;
  hasNewer: boolean;
}): CoachInviteState {
  if (status === "accepted") return "accepted";
  if (status === "revoked") return hasNewer ? "replaced" : "revoked";
  if (new Date(expiresAt).getTime() >= now) return "pending";
  return hasNewer ? "replaced" : "expired";
}
