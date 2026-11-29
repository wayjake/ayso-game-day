// Where families send money: a team's Venmo and Zelle accounts (any number,
// none included). Pure, unit tested in payment-accounts.test.ts. The server
// side is payment-accounts.server.ts.

import { plainAmount } from "./money.ts";
import type { PayProvider } from "./payment-emails.ts";

export type { PayProvider };
export const PAY_PROVIDERS: readonly PayProvider[] = ["venmo", "zelle"];
export const PROVIDER_LABELS: Record<PayProvider, string> = { venmo: "Venmo", zelle: "Zelle" };

// What families see of an account
export type PayAccount = { id: string; provider: PayProvider; handle: string; name: string | null };

export function isPayProvider(value: unknown): value is PayProvider {
  return value === "venmo" || value === "zelle";
}

// A Venmo username, from "@coach-sam", "coach-sam" or a venmo.com link
export function cleanVenmoHandle(input: string): { handle: string } | { error: string } {
  const handle = input.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?(account\.)?venmo\.com\/(u\/)?/i, "").replace(/[/?#].*$/, "");
  if (!handle) return { error: "Add the Venmo username" };
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(handle)) return { error: "That doesn't look like a Venmo username" };
  return { handle };
}

// Zelle sends to an email or a US mobile number. Phones are kept as
// (555) 123-4567, emails lowercased.
export function cleanZelleHandle(input: string): { handle: string } | { error: string } {
  const value = input.trim();
  if (!value) return { error: "Add the email or phone number the account uses for Zelle" };
  if (value.includes("@")) {
    const email = value.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email) || email.length > 120) return { error: "That doesn't look like an email address" };
    return { handle: email };
  }
  let digits = value.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  if (digits.length !== 10 || /[^\d\s().+-]/.test(value)) return { error: "That doesn't look like an email or a US phone number" };
  return { handle: `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` };
}

export function cleanHandle(provider: PayProvider, input: string) {
  return provider === "venmo" ? cleanVenmoHandle(input) : cleanZelleHandle(input);
}

// The account as people read it: @coach-sam, or the Zelle email or phone
export function accountLabel(account: { provider: PayProvider; handle: string }) {
  return account.provider === "venmo" ? `@${account.handle}` : account.handle;
}

// Opens Venmo with the amount and note filled in
export function venmoPayLink(handle: string, cents: number, note: string) {
  // encodeURIComponent, not URLSearchParams: Venmo shows a "+" for a space literally
  const query = Object.entries({ txn: "pay", amount: plainAmount(cents), note, audience: "private" })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  return `https://venmo.com/${encodeURIComponent(handle)}?${query}`;
}

// "Venmo or Zelle", "Venmo", or null with none: how a team takes payments
export function providersPhrase(accounts: { provider: PayProvider }[]) {
  const names = PAY_PROVIDERS.filter((p) => accounts.some((a) => a.provider === p)).map((p) => PROVIDER_LABELS[p]);
  return names.length ? names.join(" or ") : null;
}
