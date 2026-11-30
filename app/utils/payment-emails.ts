// Reading the payment emails a coach's inbox forwards to one of the team's
// payment accounts: Venmo's "paid you" emails, a bank's Zelle "sent you"
// emails, and the Gmail confirmation that setting up the forward sends there.
// Pure: no imports, unit tested in payment-emails.test.ts.

export const VENMO_SENDER = "venmo@venmo.com";
export const GMAIL_FORWARDING_SENDER = "forwarding-noreply@google.com";

export type PayProvider = "venmo" | "zelle";

// Banks whose Zelle emails we know the shape of, and can check came from them.
// Another bank's email in the same shape still shows up, marked unchecked.
export const ZELLE_BANKS = [
  {
    key: "wellsfargo",
    name: "Wells Fargo",
    sender: "alerts@notify.wellsfargo.com",
    domain: "wellsfargo.com",
    subject: "received money with Zelle",
  },
] as const;

// The address is <provider>-<token>@<sending domain>. The token is random per
// account, so nobody can guess another team's address.
export const PAY_TOKEN_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export const PAY_TOKEN_LENGTH = 12;

export function forwardAddress(provider: PayProvider, token: string, domain: string) {
  return `${provider}-${token}@${domain}`;
}

export function parseForwardAddress(address: string, domain: string): { provider: PayProvider; token: string } | null {
  const match = address.trim().toLowerCase().match(/^(venmo|zelle)-([a-z0-9]+)@(.+)$/);
  if (!match || match[3] !== domain.toLowerCase()) return null;
  const token = match[2];
  if (token.length !== PAY_TOKEN_LENGTH || [...token].some((c) => !PAY_TOKEN_ALPHABET.includes(c))) return null;
  return { provider: match[1] as PayProvider, token };
}

export type PaymentEmail = {
  payerName: string;
  cents: number;
  note: string | null;
  transactionId: string | null;
  sentTo: string | null; // Venmo handle without the @ (Venmo only)
  paidOn: string | null; // YYYY-MM-DD
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", reg: "®" };

function decodeEntities(value: string) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

function htmlText(html: string) {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

// "$1,250.50" → 125050; null for anything that isn't a positive amount
function amountCents(text: string) {
  const [dollars, centsPart = ""] = text.replace(/,/g, "").split(".");
  const cents = Number(dollars) * 100 + Number(centsPart.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

// A link built with URLSearchParams turns spaces into "+", and Venmo keeps
// them. A note with pluses and no spaces had its spaces turned into them.
export function cleanVenmoNote(note: string) {
  const trimmed = note.replace(/\s+/g, " ").trim();
  return !trimmed.includes(" ") && trimmed.includes("+") ? trimmed.replace(/\+/g, " ").trim() : trimmed;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function isoDate(value: string) {
  const match = value.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),\s+(\d{4})/);
  if (!match) return null;
  const month = MONTHS.indexOf(match[1].toLowerCase());
  if (month < 0) return null;
  return `${match[3]}-${String(month + 1).padStart(2, "0")}-${match[2].padStart(2, "0")}`;
}

// 04/08/2026 (US order, as banks write it)
function isoFromSlashes(value: string) {
  const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const [m, d] = [Number(match[1]), Number(match[2])];
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${match[3]}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// "Becca Berg paid you $356.00" (and "… paid your $20.00 request"). Anything
// else Venmo sends (you paid, requests, login codes) is not a payment in.
export function parseVenmoPaymentEmail(email: { subject: string | null; html: string | null; text: string | null }): PaymentEmail | null {
  const subject = (email.subject ?? "").replace(/\s+/g, " ").trim();
  const head = subject.match(/^(.+?) paid (?:you|your) \$([\d,]+(?:\.\d{1,2})?)\b/);
  if (!head) return null;
  const payerName = head[1].trim();
  const cents = amountCents(head[2]);
  if (!payerName || !cents) return null;

  const html = email.html ?? "";
  let note: string | null = null;
  const noteMatch = html.match(/<p\b[^>]*class=(["'])[^"']*\btransaction-note\b[^"']*\1[^>]*>([\s\S]*?)<\/p>/i);
  if (noteMatch) note = cleanVenmoNote(htmlText(noteMatch[2])) || null;

  const body = html ? htmlText(html) : (email.text ?? "").replace(/\s+/g, " ");
  const transactionId = body.match(/Transaction ID\s*:?\s*(\d{6,30})/i)?.[1] ?? null;
  const sentTo = body.match(/Sent to\s*:?\s*@([A-Za-z0-9_-]{1,40})/i)?.[1] ?? null;
  const dateText = body.match(/\bDate\s*:?\s*([A-Za-z]{3,9}\.? \d{1,2}, \d{4})/)?.[1];

  return { payerName, cents, note, transactionId, sentTo, paidOn: dateText ? isoDate(dateText) : null };
}

// The text of each block in an email, one per line: <p>, headings, table
// cells, or the lines of a text part. Bank emails put one fact in each.
function emailLines(email: { html: string | null; text: string | null }) {
  if (email.html) {
    return email.html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
      .split(/<\/?(?:p|h[1-6]|td|div|li|tr|br)\b[^>]*>/i)
      .map((part) => htmlText(part))
      .filter(Boolean);
  }
  return (email.text ?? "")
    .split(/\n|\|/)
    .map((line) => line.replace(/^[#\s]+/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

// A bank's "You received money with Zelle" email: "PAT RIVERA sent you
// $356.00", then Date, Confirmation and Memo (only when the sender wrote one)
// on lines of their own. "You sent money", "You added a recipient" and other
// alerts from the same bank aren't money in.
export function parseZellePaymentEmail(email: { subject: string | null; html: string | null; text: string | null }): PaymentEmail | null {
  const subject = (email.subject ?? "").replace(/\s+/g, " ").trim();
  const lines = emailLines(email);
  if (!/zelle/i.test(subject) && !lines.some((l) => /zelle/i.test(l))) return null;
  if (/\byou sent\b|\brequest(ed)?\b|\badded\b|\benroll/i.test(subject)) return null;

  let payerName: string | null = null;
  let cents: number | null = null;
  for (const line of lines) {
    const head = line.match(/^(.{2,80}?) sent you \$([\d,]+(?:\.\d{1,2})?)$/i);
    if (head) {
      payerName = head[1].trim();
      cents = amountCents(head[2]);
      break;
    }
  }
  if (!payerName || !cents || /^you\b/i.test(payerName)) return null;

  const field = (label: string) => {
    const re = new RegExp(`^${label}\\s*:\\s*(.+)$`, "i");
    for (const line of lines) {
      const match = line.match(re);
      if (match) return match[1].trim();
    }
    return null;
  };
  const date = field("Date");
  const confirmation = field("Confirmation(?: number)?");
  return {
    payerName: tidyName(payerName),
    cents,
    note: field("Memo") || null,
    transactionId: confirmation && /^[A-Za-z0-9-]{6,40}$/.test(confirmation) ? confirmation : null,
    sentTo: null,
    paidOn: date ? isoFromSlashes(date) ?? isoDate(date) : null,
  };
}

// Banks shout names ("PAT RIVERA"): shown as "Pat Rivera". Mixed case stays.
export function tidyName(name: string) {
  const trimmed = name.replace(/\s+/g, " ").trim();
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  return trimmed.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

// The Zelle bank an email came from, by its sender
export function zelleBankFor(fromEmail: string) {
  const domain = fromEmail.toLowerCase().split("@")[1] ?? "";
  return ZELLE_BANKS.find((b) => domain === b.domain || domain.endsWith(`.${b.domain}`)) ?? null;
}

// What in a note says who it's from: invoice numbers (the pay link writes
// "Team · invoice #3, #5") and a ref code (the family app writes "Team · ref ABC23")
export function invoiceNumbersIn(note: string | null): number[] {
  if (!note) return [];
  const found = new Set<number>();
  for (const match of note.matchAll(/#\s*(\d{1,6})\b/g)) found.add(Number(match[1]));
  return [...found];
}

export function refCodesIn(note: string | null): string[] {
  if (!note) return [];
  return [...new Set([...note.matchAll(/\bref\W{0,3}([A-HJ-NP-Z2-9]{5})\b/gi)].map((m) => m[1].toUpperCase()))];
}

// The words of a name, for comparing a payer to the family's contacts: case,
// punctuation and order don't matter ("SCHULZE, CRAIG" is "Craig Schulze")
export function nameKey(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, " ")
    .replace(/['-]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .sort()
    .join(" ");
}

// Gmail's "(#123456789) Gmail Forwarding Confirmation - Receive Mail from
// jake@example.com", sent to a new forwarding address before Gmail forwards
// anything to it
export function parseGmailForwardingConfirmation(subject: string | null, text: string | null) {
  const s = subject ?? "";
  if (!/forwarding confirmation/i.test(s)) return null;
  const code = s.match(/\(#\s*(\d{6,12})\)/)?.[1] ?? (text ?? "").match(/confirmation code:?\s*(\d{6,12})/i)?.[1];
  if (!code) return null;
  const from = s.match(/receive mail from\s+(\S+@\S+)/i)?.[1] ?? null;
  return { code, from };
}

// Did the email really come from this domain (venmo.com, or the bank's)?
// Resend's receiving server checks DMARC: use its `authentication` result
// when the API gives one (the caller checks the From address is on the
// domain), otherwise the Authentication-Results header it adds (authserv-id
// …rmta.net). Exactly one of those is trusted: a second one could be the
// sender's own forgery.
export function dmarcPassed(
  domain: string,
  authentication: { dmarc?: string } | null | undefined,
  headers: Record<string, string | string[]> | null | undefined
) {
  if (authentication?.dmarc) return authentication.dmarc.toLowerCase() === "pass";
  const values: string[] = [];
  for (const [key, value] of Object.entries(headers ?? {})) {
    if (key.toLowerCase() === "authentication-results") values.push(...(Array.isArray(value) ? value : [value]).map(String));
  }
  const ours = values.filter((v) => /^\s*[a-z0-9.-]*\brmta\.net\s*;/i.test(v));
  if (ours.length !== 1) return false;
  const escaped = domain.toLowerCase().replace(/\./g, "\\.");
  // The domain itself or a subdomain of it, and nothing after (venmo.com.evil.io fails)
  return new RegExp(`\\bdmarc=pass\\b[^;]*\\bheader\\.from=(?:[a-z0-9-]+\\.)*${escaped}(?=[\\s;)]|$)`, "i").test(ours[0]);
}

export function venmoDmarcPassed(
  authentication: { dmarc?: string } | null | undefined,
  headers: Record<string, string | string[]> | null | undefined
) {
  return dmarcPassed("venmo.com", authentication, headers);
}
