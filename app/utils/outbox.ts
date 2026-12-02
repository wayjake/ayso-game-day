// A chat message on its way from the browser. A send is an item here from the
// moment it's tapped until the server has it, so its bubble stays on screen the
// whole time, and a send that failed stays (with Retry and Edit) until it's sent
// or taken back. The provider and the thread components are in components/Outbox.tsx
// and MessageThread.tsx.
//
// Pure: no imports. The reducer, how a send's response is read, what a failure
// says and the copy kept in localStorage are tested in outbox.test.ts.

export type OutboxStatus = "queued" | "sending" | "sent" | "failed";

/**
 * Why a send failed. `network`: nothing reached the server. `server`: it errored,
 * so it may or may not have landed (a retry is safe: the server keeps one copy).
 * `rejected`: the server refused it, with a reason. `interrupted`: the page
 * reloaded while it was on its way.
 */
export type OutboxFailure = "network" | "server" | "rejected" | "interrupted";

export type OutboxItem = {
  /** Made in the browser per send. The server keeps one message per id, so retries are safe. */
  clientId: string;
  conversationId: string;
  /** The thread's URL, where the send is posted */
  actionPath: string;
  body: string;
  /** A thread reply's root message, else null */
  replyTo: string | null;
  /** Coach only: also email it (the composer's "Send by email") */
  alsoEmail: boolean;
  status: OutboxStatus;
  failure: OutboxFailure | null;
  /** What the server said, when it refused */
  error: string | null;
  createdAt: string;
};

export type Outcome = { ok: true; id: string | null } | { ok: false; failure: "network" | "server" | "rejected"; error: string | null };

/** What a send's response means. Anything unrecognised counts as a server failure. */
export function outcomeOf(data: unknown): Outcome {
  const d: Record<string, unknown> = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  if (d.failed === "network") return { ok: false, failure: "network", error: null };
  if (d.failed === "server") return { ok: false, failure: "server", error: null };
  if (d.ok === true) return { ok: true, id: typeof d.id === "string" ? d.id : null };
  if (typeof d.error === "string") return { ok: false, failure: "rejected", error: d.error };
  return { ok: false, failure: "server", error: null };
}

export type OutboxAction =
  | { type: "add"; item: OutboxItem }
  | { type: "sending"; clientId: string }
  | { type: "result"; clientId: string; outcome: Outcome }
  | { type: "retry"; clientId: string }
  | { type: "remove"; clientId: string }
  | { type: "delivered"; clientIds: string[] }
  | { type: "hydrate"; items: OutboxItem[] };

// Returns the same array when nothing changes, so React skips the render
export function outboxReducer(items: OutboxItem[], action: OutboxAction): OutboxItem[] {
  const change = (clientId: string, next: (item: OutboxItem) => OutboxItem) => {
    let changed = false;
    const out = items.map((i) => {
      if (i.clientId !== clientId) return i;
      const n = next(i);
      if (n !== i) changed = true;
      return n;
    });
    return changed ? out : items;
  };

  switch (action.type) {
    case "add":
      return [...items, action.item];
    case "sending":
      return change(action.clientId, (i) => (i.status === "queued" ? { ...i, status: "sending" } : i));
    case "result":
      return change(action.clientId, (i) => {
        if (i.status !== "sending") return i;
        if (action.outcome.ok) return { ...i, status: "sent", failure: null, error: null };
        return { ...i, status: "failed", failure: action.outcome.failure, error: action.outcome.error };
      });
    case "retry":
      return change(action.clientId, (i) => (i.status === "failed" ? { ...i, status: "queued", failure: null, error: null } : i));
    case "remove":
      return items.some((i) => i.clientId === action.clientId) ? items.filter((i) => i.clientId !== action.clientId) : items;
    case "delivered": {
      const ids = new Set(action.clientIds);
      return items.some((i) => ids.has(i.clientId)) ? items.filter((i) => !ids.has(i.clientId)) : items;
    }
    case "hydrate":
      return action.items;
  }
}

/**
 * The outbox read back from localStorage. Sends that were delivered are dropped;
 * ones still on their way when the page went away become failed (interrupted).
 * Anything that doesn't look like an item is ignored.
 */
export function revive(raw: unknown): OutboxItem[] {
  if (!Array.isArray(raw)) return [];
  const out: OutboxItem[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const valid =
      typeof o.clientId === "string" &&
      typeof o.conversationId === "string" &&
      typeof o.actionPath === "string" &&
      typeof o.body === "string" &&
      (o.replyTo === null || typeof o.replyTo === "string") &&
      typeof o.alsoEmail === "boolean" &&
      typeof o.createdAt === "string" &&
      (o.status === "queued" || o.status === "sending" || o.status === "failed");
    if (!valid) continue;
    const item = o as unknown as OutboxItem;
    const stillSending = item.status === "queued" || item.status === "sending";
    out.push(
      stillSending
        ? { ...item, status: "failed", failure: "interrupted", error: null }
        : { ...item, failure: item.failure ?? "server", error: typeof o.error === "string" ? o.error : null }
    );
  }
  return out;
}

/** Sends in this conversation (a thread's replies when replyTo is set) that the list doesn't show yet */
export function outgoingFor(
  items: OutboxItem[],
  where: { conversationId: string; replyTo: string | null },
  delivered: ReadonlySet<string>
): OutboxItem[] {
  return items
    .filter((i) => i.conversationId === where.conversationId && i.replyTo === where.replyTo && !delivered.has(i.clientId))
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
}

/** What a failed send says under its bubble */
export function failureText(item: Pick<OutboxItem, "failure" | "error" | "alsoEmail">): string {
  const neither = item.alsoEmail ? " It didn't go by email either." : "";
  switch (item.failure) {
    case "network":
      return `No connection, so it wasn't sent.${neither}`;
    case "server":
      return `Couldn't send it. Retry won't post it twice.${neither}`;
    case "interrupted":
      return "The page reloaded before it was sent.";
    case "rejected":
      return item.error ?? "It couldn't be sent.";
    default:
      return "It couldn't be sent.";
  }
}

/** A new id for a send: a UUID, from crypto.randomUUID where the page is a secure context */
export function newClientId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}
