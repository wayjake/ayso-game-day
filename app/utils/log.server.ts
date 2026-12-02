import { createHash } from "node:crypto";

// Structured logs for Vercel's runtime log. Every line is one JSON object with
// `event` as a stable name to search on (for example `invite.accepted` or
// `loader.team`), so a filter like `"event":"loader.team"` finds them all.
//
// Keep personal data out of fields. Put ids in (user, team, invite), and for an
// email use `refOf()`, which hashes it so two logs about the same address still
// match without showing the address.

export type LogLevel = "info" | "warn" | "error";
export type LogValue = string | number | boolean | null | undefined;
export type LogFields = Record<string, LogValue>;

const MAX_TEXT = 300;

/** A string cut to `max` characters, for messages that can run long; null when there's nothing */
export function clipText(value: string | null | undefined, max = MAX_TEXT): string | null {
  if (!value) return null;
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function clip(value: string, max = MAX_TEXT) {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

/** A short, stable hash of an email or other personal value, for matching logs without showing it */
export function refOf(value: string | null | undefined): string | null {
  if (!value) return null;
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 12);
}

/** Message, name and the top of the stack for an error, clipped */
export function errorFields(error: unknown): LogFields {
  if (error instanceof Error) {
    const stack = error.stack?.split("\n").slice(0, 6).join("\n");
    return {
      error_name: error.name,
      error_message: clip(error.message),
      error_stack: stack ? clip(stack, 900) : undefined,
    };
  }
  return { error_message: clip(String(error)) };
}

export function logEvent(event: string, fields: LogFields = {}, level: LogLevel = "info") {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

const round = (ms: number) => Math.round(ms);

/**
 * Runs `fn` and logs how long it took (`ms`) and how it ended. A redirect or a
 * response thrown on purpose (a 404, a login redirect) is logged as `outcome:
 * response` and isn't an error; anything else is logged as an error and rethrown.
 */
export async function timed<T>(event: string, fields: LogFields, fn: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    const result = await fn();
    logEvent(event, { ...fields, outcome: "ok", ms: round(performance.now() - start) });
    return result;
  } catch (error) {
    const ms = round(performance.now() - start);
    if (error instanceof Response) {
      logEvent(event, { ...fields, outcome: "response", status: error.status, location: error.headers.get("location"), ms });
    } else {
      logEvent(event, { ...fields, outcome: "throw", ms, ...errorFields(error) }, "error");
    }
    throw error;
  }
}

/** Wraps a route's loader or action so each call is timed under `event` */
export function timedRoute<A, R>(event: string, fn: (args: A) => Promise<R>) {
  return (args: A) => timed(event, {}, () => fn(args));
}
