// Club and league leads from /clubs: the form's choices, reading and checking
// it, and the email that tells the team about a new lead. Pure, unit tested.
// The payload shape is the contract with the CRM's intake (docs/roadmap.md,
// Phase 1), so add fields rather than renaming them.

import { emailColors as colors } from "./email-colors.ts";

export const ORG_TYPES = [
  { value: "league", label: "League" },
  { value: "club", label: "Club" },
  { value: "school", label: "School" },
  { value: "rec", label: "Rec department" },
  { value: "other", label: "Something else" },
] as const;

export const TEAM_COUNTS = ["1–5", "6–20", "21–50", "50+"] as const;

export const AGE_KINDS = [
  { value: "youth", label: "Youth" },
  { value: "adult", label: "Adult" },
  { value: "both", label: "Both" },
] as const;

export const SHORT_MAX = 120;
export const LONG_MAX = 2000;

// How many leads one IP can send in an hour before the form stops taking them
export const LEADS_PER_IP_PER_HOUR = 5;

export type LeadFields = {
  name: string;
  email: string;
  phone: string | null;
  role: string;
  orgName: string;
  orgType: (typeof ORG_TYPES)[number]["value"];
  teamCount: (typeof TEAM_COUNTS)[number];
  ages: (typeof AGE_KINDS)[number]["value"];
  city: string;
  state: string;
  nextSeason: string;
  currentTool: string | null;
  notes: string | null;
};

export type LeadPayload = LeadFields & { source: string; submittedAt: string; userAgent: string | null };

type FormLike = { get(name: string): unknown };

// The hidden field a person never sees. A bot that fills it gets the same
// thank-you, and nothing is saved.
export const HONEYPOT = "website";

export function isSpam(form: FormLike) {
  const v = form.get(HONEYPOT);
  return typeof v === "string" && v.trim() !== "";
}

export function readLeadForm(form: FormLike): { error: string; field: keyof LeadFields } | { values: LeadFields } {
  const text = (name: string, max = SHORT_MAX) => {
    const v = form.get(name);
    return typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : "";
  };
  const line = (name: string) => text(name).replace(/\s+/g, " ");
  const optional = (v: string) => (v === "" ? null : v);

  const name = line("name");
  const email = line("email").toLowerCase();
  const role = line("role");
  const orgName = line("orgName");
  const orgType = line("orgType");
  const teamCount = line("teamCount");
  const ages = line("ages");
  const city = line("city");
  const state = line("state");
  const nextSeason = line("nextSeason");

  if (!name) return { error: "Add your name.", field: "name" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Add an email we can reply to.", field: "email" };
  if (!role) return { error: "Say what your role is.", field: "role" };
  if (!orgName) return { error: "Add your league or club's name.", field: "orgName" };
  if (!ORG_TYPES.some((t) => t.value === orgType)) return { error: "Pick what kind of organization it is.", field: "orgType" };
  if (!TEAM_COUNTS.some((c) => c === teamCount)) return { error: "Pick about how many teams you have.", field: "teamCount" };
  if (!AGE_KINDS.some((a) => a.value === ages)) return { error: "Pick youth, adult or both.", field: "ages" };
  if (!city || !state) return { error: "Add your city and state.", field: city ? "state" : "city" };
  if (!nextSeason) return { error: "Say when your next season starts.", field: "nextSeason" };

  return {
    values: {
      name,
      email,
      phone: optional(line("phone")),
      role,
      orgName,
      orgType: orgType as LeadFields["orgType"],
      teamCount: teamCount as LeadFields["teamCount"],
      ages: ages as LeadFields["ages"],
      city,
      state,
      nextSeason,
      currentTool: optional(line("currentTool")),
      notes: optional(text("notes", LONG_MAX)),
    },
  };
}

const labelOf = <T extends { value: string; label: string }>(list: readonly T[], value: string) =>
  list.find((x) => x.value === value)?.label ?? value;

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// The whole lead, since nothing in the app shows the outbox
export function leadEmail(lead: LeadPayload) {
  const oneLine = (v: string) => v.replace(/[\r\n]+/g, " ").trim();
  const subject = oneLine(`New ${labelOf(ORG_TYPES, lead.orgType).toLowerCase()} lead: ${lead.orgName} (${lead.teamCount} teams)`);

  const rows: [string, string | null][] = [
    ["Name", lead.name],
    ["Email", lead.email],
    ["Phone", lead.phone],
    ["Role", lead.role],
    ["Organization", lead.orgName],
    ["Kind", labelOf(ORG_TYPES, lead.orgType)],
    ["Teams", lead.teamCount],
    ["Youth or adult", labelOf(AGE_KINDS, lead.ages)],
    ["Where", `${lead.city}, ${lead.state}`],
    ["Next season", lead.nextSeason],
    ["Uses now", lead.currentTool],
    ["Anything else", lead.notes],
    ["Sent", lead.submittedAt],
  ];
  const shown = rows.filter((r): r is [string, string] => Boolean(r[1]));

  const text = [`${lead.name} from ${lead.orgName} asked about BenchTalk for clubs.`, "", ...shown.map(([k, v]) => `${k}: ${v}`), "", "Reply to this email to answer them."].join("\n");

  const html = `<div style="font-family:system-ui,sans-serif;color:${colors.ink};font-size:16px;line-height:24px">
<p>${escapeHtml(lead.name)} from <strong>${escapeHtml(lead.orgName)}</strong> asked about BenchTalk for clubs.</p>
<table style="border-collapse:collapse">${shown
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 16px 6px 0;color:${colors.muted};vertical-align:top;border-bottom:1px solid ${colors.line}">${escapeHtml(k)}</td><td style="padding:6px 0;vertical-align:top;border-bottom:1px solid ${colors.line};white-space:pre-wrap">${escapeHtml(v)}</td></tr>`
    )
    .join("")}</table>
<p style="color:${colors.muted}">Reply to this email to answer them.</p>
</div>`;

  return { subject, text, html };
}
