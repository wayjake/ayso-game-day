// Where a schedule reminder sends a family to answer an event (pure, unit
// tested). A family on the app lands on their schedule, where the event's Yes /
// No / Maybe buttons are; a family not on it yet goes to sign-in first, with
// their email filled in. Nothing here writes an answer: mail scanners open
// links, so the link is GET-safe and the answer stays behind the signed-in POST.

export type RsvpEvent = { type: "game" | "practice"; id: string };

/** The id of the event's card on the family schedule, so a link can land on it */
export function eventAnchor(event: RsvpEvent) {
  return `event-${event.type}-${event.id}`;
}

/** `origin` has no trailing slash */
export function rsvpCtaHref(origin: string, event: RsvpEvent, family: { email: string; onApp: boolean }) {
  if (family.onApp) return `${origin}/family#${eventAnchor(event)}`;
  return `${origin}/user/magic-link?email=${encodeURIComponent(family.email)}`;
}

export function rsvpCtaLabel(onApp: boolean) {
  return onApp ? "Answer in the app" : "Sign in to answer";
}
