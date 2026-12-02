import type { Route } from "./+types/api.client-log";
import { logEvent, type LogFields } from "~/utils/log.server";

// Receives reports from the browser (utils/client-log.ts): errors an error
// boundary caught and navigations that took long. Writes them to Vercel's
// runtime logs. No sign-in is needed, since the failures we want most happen on
// pages that can't load one (an invite, a page that wouldn't render). The body
// is capped and every value is clipped, so this can't be used to fill the logs.

const MAX_BYTES = 4000;
const MAX_KEYS = 20;

export async function action({ request }: Route.ActionArgs) {
  const text = await request.text();
  if (text.length > MAX_BYTES) return new Response(null, { status: 413 });

  let report: unknown;
  try {
    report = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!report || typeof report !== "object" || Array.isArray(report)) return new Response(null, { status: 400 });

  const { event: rawEvent, ...rest } = report as Record<string, unknown>;
  const event = typeof rawEvent === "string" && /^client\.[a-z_.]{1,40}$/.test(rawEvent) ? rawEvent : "client.report";

  const fields: LogFields = {};
  for (const [key, value] of Object.entries(rest).slice(0, MAX_KEYS)) {
    if (!/^[a-z_]{1,40}$/.test(key)) continue;
    if (typeof value === "string") fields[key] = value.slice(0, 300);
    else if (typeof value === "number" || typeof value === "boolean" || value === null) fields[key] = value;
  }

  logEvent(event, { ...fields, source: "browser" }, event === "client.error" ? "error" : "info");
  return new Response(null, { status: 204 });
}
