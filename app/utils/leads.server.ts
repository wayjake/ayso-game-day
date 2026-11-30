import crypto from "node:crypto";
import { and, count, eq, gt } from "drizzle-orm";
import { db } from "~/db";
import { leadOutbox, users } from "~/db/schema";
import { sendEmail } from "~/utils/email.server";
import { LEADS_PER_IP_PER_HOUR, leadEmail, type LeadFields, type LeadPayload } from "~/utils/leads";

// Club and league leads (docs/roadmap.md, Phase 1). Each one is written to
// `leadOutbox` first, then emailed to the app's admins; a failed email never
// loses the lead. Forwarding to the CRM comes when the CRM exists.

function clientIp(request: Request) {
  // Vercel puts the caller first in x-forwarded-for
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || null;
}

// The IP is only ever stored as an HMAC, for the rate limit
function hashIp(ip: string | null) {
  if (!ip) return null;
  return crypto.createHmac("sha256", process.env.SESSION_SECRET || "dev-secret").update(`lead-ip:${ip}`).digest("hex");
}

export async function saveLead(request: Request, values: LeadFields): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = new Date();
  const ipHash = hashIp(clientIp(request));

  if (ipHash) {
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
    const [{ n }] = await db
      .select({ n: count() })
      .from(leadOutbox)
      .where(and(eq(leadOutbox.ipHash, ipHash), gt(leadOutbox.submittedAt, hourAgo)));
    if (n >= LEADS_PER_IP_PER_HOUR) {
      return { ok: false, error: "We've had a few of these from you already. Try again in an hour, or email us." };
    }
  }

  const payload: LeadPayload = {
    ...values,
    source: "clubs",
    submittedAt: now.toISOString(),
    userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
  };
  await db.insert(leadOutbox).values({ payload: JSON.stringify(payload), ipHash, submittedAt: payload.submittedAt });

  try {
    await emailAdmins(payload);
  } catch (error) {
    console.error("Lead saved, but the email to admins failed:", error);
  }
  return { ok: true };
}

// To each admin's own address (not their sending address, which is on the
// receiving domain and would come back through the inbound webhook)
async function emailAdmins(lead: LeadPayload) {
  const admins = await db.select({ email: users.email }).from(users).where(eq(users.role, "admin"));
  if (admins.length === 0) {
    console.warn("New club lead, but there are no admin users to email:", lead.orgName);
    return;
  }
  const { subject, text, html } = leadEmail(lead);
  for (const admin of admins) {
    const result = await sendEmail({ to: admin.email, subject, text, html, replyTo: lead.email, tags: [{ name: "kind", value: "lead" }] });
    if (!result.sent) console.warn(`Club lead email to an admin not sent: ${result.error}`);
  }
}
