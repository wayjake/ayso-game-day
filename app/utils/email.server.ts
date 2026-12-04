import crypto from "node:crypto";
import { isTeamCode } from "~/utils/ids";

// Email through Resend's REST API. Nothing is sent unless both RESEND_API_KEY
// and EMAIL_FROM are set, so callers must handle `sent: false` (invites, for
// example, fall back to a copyable link).
//
// Sign-in and invite mail goes out from EMAIL_FROM. Announcements and coach
// replies go out from the coach's own address on the same domain (see
// `coachFromAddress`), and replies to them come back through Resend receiving
// to /api/email/webhook.

const API = "https://api.resend.com";

export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

function headers(extra: Record<string, string> = {}) {
  return {
    Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
    "Content-Type": "application/json",
    // Resend rejects requests without one
    "User-Agent": "ayso-game-day",
    ...extra,
  };
}

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  from?: string; // "Name <addr@domain>"; defaults to EMAIL_FROM
  replyTo?: string;
  headers?: Record<string, string>;
  tags?: { name: string; value: string }[];
  idempotencyKey?: string;
};

// Resend allows 10 requests a second for the whole account (receiving fetches
// count too). On 2026-12-04 an announcement to 21 families fired every send in
// half a second and Resend refused 11 of them. So sends from this process start
// at most one per GAP_MS, and a rate-limit refusal waits and tries again. The
// daily and monthly quota errors are 429s as well, but waiting won't clear
// them, so only `rate_limit_exceeded` (and Resend's own 5xx) are retried.
const GAP_MS = 125;
const MAX_ATTEMPTS = 4;
let nextStart = 0;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function takeTurn() {
  const now = Date.now();
  const at = Math.max(now, nextStart);
  nextStart = at + GAP_MS;
  if (at > now) await sleep(at - now);
}

function retryDelay(response: Response, attempt: number) {
  const seconds = Number(response.headers.get("retry-after") ?? response.headers.get("ratelimit-reset"));
  const base = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 1000 * attempt;
  return Math.min(base, 10_000) + Math.random() * 250;
}

export async function sendEmail(email: OutgoingEmail): Promise<{ sent: boolean; id?: string; error?: string }> {
  if (!isEmailConfigured()) {
    return { sent: false, error: "Email is not configured" };
  }

  const body = JSON.stringify({
    from: email.from || process.env.EMAIL_FROM,
    to: [email.to],
    subject: email.subject,
    html: email.html,
    text: email.text,
    ...(email.replyTo ? { reply_to: email.replyTo } : {}),
    ...(email.headers ? { headers: email.headers } : {}),
    ...(email.tags ? { tags: email.tags } : {}),
  });

  try {
    for (let attempt = 1; ; attempt++) {
      await takeTurn();
      const response = await fetch(`${API}/emails`, {
        method: "POST",
        headers: headers(email.idempotencyKey ? { "Idempotency-Key": email.idempotencyKey } : {}),
        body,
      });

      if (response.ok) {
        const json = (await response.json().catch(() => ({}))) as { id?: string };
        return { sent: true, id: json.id };
      }

      const text = await response.text();
      const name = (() => {
        try {
          return (JSON.parse(text) as { name?: string }).name ?? "";
        } catch {
          return "";
        }
      })();
      const retryable = (response.status === 429 && name === "rate_limit_exceeded") || response.status >= 500;
      if (retryable && attempt < MAX_ATTEMPTS) {
        const wait = retryDelay(response, attempt);
        console.warn(`Resend ${response.status} ${name}, retrying in ${Math.round(wait)}ms (attempt ${attempt})`);
        await sleep(wait);
        continue;
      }

      console.error("Resend error:", response.status, text);
      const reason = name === "daily_quota_exceeded" || name === "monthly_quota_exceeded" ? ` (${name.replace(/_/g, " ")})` : "";
      return { sent: false, error: `Email provider returned ${response.status}${reason}` };
    }
  } catch (error) {
    console.error("Error sending email:", error);
    return { sent: false, error: "Failed to send email" };
  }
}

// ---------------------------------------------------------------------------
// Who family mail is really delivered to.
//
// Outside production, mail to families goes to the coach who sent it instead,
// so testing against real rosters never emails a real parent. Vercel preview
// deploys run with NODE_ENV=production, so they count as testing too. Set
// EMAIL_DELIVER_TO_FAMILIES=true to send for real anywhere.

function deliversToFamilies() {
  if (process.env.EMAIL_DELIVER_TO_FAMILIES === "true") return true;
  return process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview";
}

export function familyDeliveryAddress(familyEmail: string, coachEmail: string) {
  return deliversToFamilies() ? familyEmail : coachEmail;
}

export function isFamilyDeliveryRedirected() {
  return !deliversToFamilies();
}

// ---------------------------------------------------------------------------
// Sender addresses

function bareAddress(value: string) {
  const match = value.match(/<([^>]+)>/);
  return (match ? match[1] : value).trim().toLowerCase();
}

export function sendingDomain() {
  const from = process.env.EMAIL_FROM;
  return from ? bareAddress(from).split("@")[1] ?? null : null;
}

// True when an address is on the domain Resend sends for
export function isOnSendingDomain(address: string) {
  const domain = sendingDomain();
  return Boolean(domain && address.trim().toLowerCase().endsWith(`@${domain}`));
}

function displayName(name: string) {
  // Quote it so commas and the like don't break the header
  return `"${name.replace(/["\\\r\n]/g, "")}"`;
}

function slug(value: string, max: number) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "");
}

// One address per coach per team, e.g. jake.thunder.k7xm2pq-1a6c5e40@benchtalk.app.
// Only the trailing "<team code>-<end of the coach's id>" identifies it: two
// UUIDs wouldn't fit in the 64 characters an address's local part allows. The
// names are for people, so renaming a team or coach doesn't break replies to
// old mail.
const COACH_KEY_LENGTH = 8;

export function coachTeamAddress(
  coach: { id: string; name: string | null; email: string },
  team: { code: string; name: string }
) {
  const domain = sendingDomain();
  if (!domain) return null;
  const coachPart = slug(coach.name?.trim().split(/\s+/)[0] || coach.email.split("@")[0], 20) || "coach";
  const teamPart = slug(team.name, 20) || "team";
  return `${coachPart}.${teamPart}.${team.code}-${coach.id.slice(-COACH_KEY_LENGTH)}@${domain}`;
}

// The team (by code) and the end of the coach's id that a coach+team address
// stands for. The caller finds the coach on that team's staff whose id ends
// with coachKey, which also checks they're on it: anyone can type any address.
export function parseCoachTeamAddress(address: string) {
  const domain = sendingDomain();
  if (!domain) return null;
  const match = address.trim().toLowerCase().match(/\.([a-z0-9]+)-([0-9a-f]{8})@(.+)$/);
  if (!match || match[3] !== domain || !isTeamCode(match[1])) return null;
  return { teamCode: match[1], coachKey: match[2] };
}

// "Jake Berg" <jake@benchtalk.app> for an admin with their own address,
// otherwise the coach+team address (or the shared one when there's no team)
export function coachFromAddress(
  coach: { id: string; name: string | null; email: string; sendingEmail: string | null },
  team?: { code: string; name: string } | null
) {
  const address =
    coach.sendingEmail && isOnSendingDomain(coach.sendingEmail)
      ? coach.sendingEmail
      : (team && coachTeamAddress(coach, team)) || bareAddress(process.env.EMAIL_FROM ?? "");
  const name = coach.name?.trim() || coach.email.split("@")[0];
  return { header: `${displayName(name)} <${address}>`, address };
}

// ---------------------------------------------------------------------------
// Receiving

export type ReceivedEmail = {
  id: string;
  from: string;
  to: string[];
  subject: string | null;
  text: string | null;
  html: string | null;
  headers: Record<string, string | string[]> | null;
  message_id: string | null;
  created_at: string;
  authentication: { spf?: string; dkim?: string; dmarc?: string } | null;
};

export async function getReceivedEmail(id: string): Promise<ReceivedEmail | null> {
  if (!process.env.RESEND_API_KEY) return null;
  const response = await fetch(`${API}/emails/receiving/${encodeURIComponent(id)}`, { headers: headers() });
  if (!response.ok) {
    console.error("Resend receiving error:", response.status, await response.text());
    return null;
  }
  return (await response.json()) as ReceivedEmail;
}

// ---------------------------------------------------------------------------
// Webhook signatures (Svix scheme): HMAC-SHA256 over "id.timestamp.body" keyed
// with the base64-decoded part of the whsec_ secret. Fails closed.

const TOLERANCE_SECONDS = 5 * 60;

export function verifyWebhook(
  rawBody: string,
  h: { id: string | null; timestamp: string | null; signature: string | null },
  secret = process.env.RESEND_WEBHOOK_SECRET,
  now = Date.now()
) {
  if (!secret || !h.id || !h.timestamp || !h.signature) return false;
  const ts = Number(h.timestamp);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > TOLERANCE_SECONDS) return false;

  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  const expected = crypto.createHmac("sha256", key).update(`${h.id}.${h.timestamp}.${rawBody}`).digest();

  return h.signature.split(" ").some((entry) => {
    const [version, sig] = entry.split(",");
    if (version !== "v1" || !sig) return false;
    const given = Buffer.from(sig, "base64");
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}

// ---------------------------------------------------------------------------

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Plain text to simple HTML paragraphs, with links left as text
export function textToHtml(value: string) {
  return value
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}
