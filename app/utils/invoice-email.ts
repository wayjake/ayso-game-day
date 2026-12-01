// The invoice email: a team's own subject and message, with placeholders
// filled in per family. Used by the server to send and by the Invoices page to
// preview, so what the coach sees is what goes out. Pure, unit tested.
//
// The coach writes only words. The line items, the amount-due sentence and the
// pay button are built here, so a family due money back never reads "You owe".

import type { TeamKind } from "./team-words.ts";
import { formatCents, type Cents } from "./money.ts";
import { emailColors } from "./email-colors.ts";

export const DEFAULT_INVOICE_SUBJECT = "{team}: invoice #{number} for {total}";

export const DEFAULT_INVOICE_BODY = `Hi,

Here's invoice #{number} from {team}, for {family}:

{items}

{balance}

{pay_link}

Questions? Just reply to this email.

{coach}`;

export const SUBJECT_MAX = 200;
export const BODY_MAX = 5000;

export const INVOICE_PLACEHOLDERS: { key: string; label: string; hint: string }[] = [
  { key: "family", label: "Family", hint: "Who it's for, like “Holden & Jude Smith”" },
  { key: "players", label: "Kids' first names", hint: "Like “Holden and Jude”" },
  { key: "team", label: "Team", hint: "The team's name" },
  { key: "number", label: "Invoice #", hint: "The invoice number" },
  { key: "total", label: "Invoice total", hint: "This invoice's total" },
  { key: "items", label: "Line items", hint: "Each share on this invoice, as a table" },
  { key: "balance", label: "Amount due", hint: "“You owe $X in all”, or what's coming back to them" },
  { key: "pay_link", label: "Pay button", hint: "The button to see it and pay, no sign-in needed" },
  { key: "coach", label: "Your name", hint: "The sender's name" },
];

// The editor's Insert buttons on an adult team, where {family} is the player
// and {players} their first name. The keys, and saved templates, stay the same.
export function invoicePlaceholders(kind: TeamKind = "youth") {
  if (kind !== "adult") return INVOICE_PLACEHOLDERS;
  return INVOICE_PLACEHOLDERS.map((p) =>
    p.key === "family"
      ? { ...p, label: "Player", hint: "Who it's for, like “Ava Smith”" }
      : p.key === "players"
        ? { ...p, label: "First name", hint: "Like “Ava”" }
        : p
  );
}

export type InvoiceEmailTemplate = { subject: string | null; body: string | null };

export type InvoiceEmailData = {
  team: string;
  coach: string;
  number: number;
  family: string;
  players: string[]; // full names; the email uses first names
  // refundableCents: how much of the line could come back (see refundablePart)
  lines: { label: string; cents: Cents; refundableCents?: Cents }[];
  totalCents: Cents;
  // What the family owes across all their invoices once this one is out (negative: due back)
  balanceCents: Cents;
  payUrl: string;
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

// "Holden", "Holden and Jude", "Ava, Holden and Jude"
export function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// How much of an invoice line could come back to the family: the expense's
// refundable part (the $400 referee deposit in a $1,100 entry) in proportion to
// the line, rounded toward zero. The base is the larger of the total and what
// the shares add up to (rounding and the locked share price can take them
// over), so the parts never add up to more than the refundable amount.
// Worked out when the invoice is shown, from the expense as it is now, so it's
// only ever "could": nothing once the expense is settled (refunds received are
// in the settle-up by then) or for lines that aren't shares (refunds, covers).
export type RefundRule = {
  refundable: boolean;
  refundableCents: Cents | null; // null: all of it
  baseCents: Cents | null; // the larger of the total and the shares added up
  settled: boolean;
};

export function refundablePart(cents: Cents, rule: RefundRule | undefined): Cents {
  if (!rule || !rule.refundable || rule.settled || cents === 0) return 0;
  if (rule.refundableCents === null) return cents;
  if (!rule.baseCents || rule.baseCents <= 0) return 0;
  const part = Math.trunc((cents * Math.min(rule.refundableCents, rule.baseCents)) / rule.baseCents);
  return part === 0 ? 0 : part; // no −0
}

// Less what's already been refunded. Each group (one expense and one person)
// has its refunds taken off its lines oldest first; lowered shares are left as
// they are. Returns what's left of each line, and each group's refunds not used up.
export function lessRefunded(lines: { group: string; cents: Cents }[], refunded: Map<string, Cents>) {
  const left = new Map(refunded);
  const parts = lines.map((l) => {
    const r = left.get(l.group) ?? 0;
    if (l.cents <= 0 || r <= 0) return l.cents;
    const used = Math.min(r, l.cents);
    left.set(l.group, r - used);
    return l.cents - used;
  });
  return { parts, left };
}

// What could come back across an invoice's lines (a lowered share counts against it)
export function refundableTotal(lines: { refundableCents?: Cents }[]): Cents {
  return Math.max(0, lines.reduce((sum, l) => sum + (l.refundableCents ?? 0), 0));
}

// "$42.18 refundable*" under a line (only shown when it's more than nothing)
export function refundableLineText(cents: Cents) {
  return `${formatCents(cents)} refundable*`;
}

// The footnote under an invoice with anything refundable on it
export function refundableFootnote(totalCents: Cents) {
  return `*Up to ${formatCents(totalCents)} of this could come back to you later, like a deposit returned to the team. It isn't guaranteed.`;
}

// A line on an invoice that covers more than one kid names whose it is
export function invoiceLineLabel(label: string, who: string, severalKids: boolean) {
  return severalKids ? `${label} (${firstName(who)})` : label;
}

// −$12.00 for money back, with a real minus sign
export function signedAmount(cents: Cents) {
  return `${cents < 0 ? "−" : ""}${formatCents(Math.abs(cents))}`;
}

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// What the coach saved, or the default when it's empty or the same as the default
export function cleanTemplate(subject: string, body: string): { subject: string | null; body: string | null } {
  const s = subject.replace(/[\r\n]+/g, " ").trim().slice(0, SUBJECT_MAX);
  const b = body.replace(/\r\n?/g, "\n").trim().slice(0, BODY_MAX);
  return {
    subject: !s || s === DEFAULT_INVOICE_SUBJECT ? null : s,
    body: !b || b === DEFAULT_INVOICE_BODY ? null : b,
  };
}

const PLACEHOLDER = /\{\s*([a-z_]+)\s*\}/gi;
const BLOCK = /(\{\s*(?:items|pay_link)\s*\})/i;

function values(d: InvoiceEmailData) {
  const owed = Math.max(0, d.balanceCents);
  const dueBack = Math.max(0, -d.balanceCents);
  return {
    owed,
    dueBack,
    plain: {
      family: d.family,
      players: joinNames(d.players.map(firstName)),
      team: d.team,
      number: String(d.number),
      total: signedAmount(d.totalCents),
      coach: d.coach,
      balance:
        owed > 0 ? `You owe ${formatCents(owed)} in all.`
        : dueBack > 0 ? `The team owes you ${formatCents(dueBack)}. The coach will pay it back.`
        : "You're all paid up.",
    } as Record<string, string>,
  };
}

// Shared with the receipt email (receipt-email.ts)
export function fillPlaceholders(text: string, plain: Record<string, string>, html: boolean) {
  const out = html ? escapeHtml(text) : text;
  return out.replace(PLACEHOLDER, (whole, key: string) => {
    const v = plain[key.toLowerCase()];
    if (v === undefined) return whole;
    return html ? escapeHtml(v) : v;
  });
}

export function renderInvoiceEmail(template: InvoiceEmailTemplate, d: InvoiceEmailData) {
  const subjectTpl = template.subject?.trim() || DEFAULT_INVOICE_SUBJECT;
  let body = template.body?.trim() || DEFAULT_INVOICE_BODY;
  // The pay link is the point of the email, so it's never left out
  if (!/\{\s*pay_link\s*\}/i.test(body)) body = `${body}\n\n{pay_link}`;
  const { owed, plain } = values(d);
  const refundable = refundableTotal(d.lines);

  const subject = fillPlaceholders(subjectTpl.replace(BLOCK, "").replace(/[\r\n]+/g, " "), plain, false)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SUBJECT_MAX);

  const parts = body.split(BLOCK);
  const isBlock = (p: string, key: string) => new RegExp(`^\\{\\s*${key}\\s*\\}$`, "i").test(p);

  // Plain text
  const text = parts
    .map((p) => {
      if (isBlock(p, "items")) {
        return [
          ...d.lines.map((l) => `  ${l.label}: ${signedAmount(l.cents)}${(l.refundableCents ?? 0) > 0 ? ` (${refundableLineText(l.refundableCents!)})` : ""}`),
          `  Total: ${signedAmount(d.totalCents)}`,
          ...(refundable > 0 ? ["", refundableFootnote(refundable)] : []),
        ].join("\n");
      }
      if (isBlock(p, "pay_link")) return owed > 0 ? `Pay ${formatCents(owed)} here, no sign-in needed:\n${d.payUrl}` : `See your invoices here, no sign-in needed:\n${d.payUrl}`;
      return fillPlaceholders(p, plain, false);
    })
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // HTML: the coach's paragraphs, with the table and button between them
  const cell = `padding:6px 0;border-bottom:1px solid ${emailColors.line}`;
  const html = parts
    .map((p) => {
      if (isBlock(p, "items")) {
        return `<table style="width:100%;border-collapse:collapse;font-size:14px;margin:0 0 16px">
${d.lines.map((l) => `<tr><td style="${cell};color:${emailColors.muted}">${escapeHtml(l.label)}${(l.refundableCents ?? 0) > 0 ? `<br><span style="font-size:13px">${escapeHtml(refundableLineText(l.refundableCents!))}</span>` : ""}</td><td style="${cell};text-align:right;white-space:nowrap;vertical-align:top">${signedAmount(l.cents)}</td></tr>`).join("\n")}
<tr><td style="padding:8px 0;font-weight:600">Total</td><td style="padding:8px 0;text-align:right;font-weight:600">${signedAmount(d.totalCents)}</td></tr>
</table>${refundable > 0 ? `\n<p style="margin:-8px 0 16px;color:${emailColors.muted};font-size:13px">${escapeHtml(refundableFootnote(refundable))}</p>` : ""}`;
      }
      if (isBlock(p, "pay_link")) {
        return `<p style="margin:0 0 16px"><a href="${escapeHtml(d.payUrl)}" style="display:inline-block;background:${emailColors.primary};color:${emailColors.onPrimary};text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px">${owed > 0 ? `See it and pay ${formatCents(owed)}` : "See your invoices"}</a><br><span style="color:${emailColors.muted};font-size:13px">No sign-in needed.</span></p>`;
      }
      return paragraphsHtml(p, plain);
    })
    .filter(Boolean)
    .join("\n");

  return { subject, text, html: emailHtml(html) };
}

// The coach's words as HTML paragraphs: a blank line starts a new one
export function paragraphsHtml(text: string, plain: Record<string, string>) {
  return text
    .split(/\n\s*\n/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map((para) => `<p style="margin:0 0 16px">${fillPlaceholders(para, plain, true).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

export function emailHtml(inner: string) {
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.5;color:${emailColors.ink};max-width:520px">\n${inner}\n</div>`;
}
