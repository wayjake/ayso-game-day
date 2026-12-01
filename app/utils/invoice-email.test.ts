import { test } from "node:test";
import assert from "node:assert/strict";
import { INVOICE_PLACEHOLDERS, invoicePlaceholders, DEFAULT_INVOICE_BODY, DEFAULT_INVOICE_SUBJECT, cleanTemplate, invoiceLineLabel, joinNames, lessRefunded, refundablePart, refundableTotal, renderInvoiceEmail, type InvoiceEmailData, type RefundRule } from "./invoice-email.ts";

const data: InvoiceEmailData = {
  team: "U14 All Stars",
  coach: "Jake",
  number: 7,
  family: "Holden & Jude Smith",
  players: ["Holden Smith", "Jude Smith"],
  lines: [
    { label: "Quartz Hill Kickmas (Holden)", cents: 5800 },
    { label: "Quartz Hill Kickmas (Jude)", cents: 11600 },
  ],
  totalCents: 17400,
  balanceCents: 17400,
  payUrl: "https://benchtalk.app/pay/abc",
};

test("the default template reads like the old email", () => {
  const e = renderInvoiceEmail({ subject: null, body: null }, data);
  assert.equal(e.subject, "U14 All Stars: invoice #7 for $174.00");
  assert.match(e.text, /^Hi,\n\nHere's invoice #7 from U14 All Stars, for Holden & Jude Smith:/);
  assert.match(e.text, /  Quartz Hill Kickmas \(Holden\): \$58\.00\n  Quartz Hill Kickmas \(Jude\): \$116\.00\n  Total: \$174\.00/);
  assert.match(e.text, /You owe \$174\.00 in all\./);
  assert.match(e.text, /Pay \$174\.00 here, no sign-in needed:\nhttps:\/\/benchtalk\.app\/pay\/abc/);
  assert.match(e.html, /See it and pay \$174\.00/);
  assert.match(e.html, /<table/);
  assert.match(e.html, /Holden &amp; Jude Smith/);
});

test("the coach's words are escaped and placeholders filled", () => {
  const e = renderInvoiceEmail({ subject: "Fees for {players}\n<b>", body: "Hey {players} <script>!\nLine two\n\n{items}\n\nThanks, {coach}" }, data);
  assert.equal(e.subject, "Fees for Holden and Jude <b>");
  assert.doesNotMatch(e.html, /<script>/);
  assert.match(e.html, /Hey Holden and Jude &lt;script&gt;!<br>Line two/);
  // Pay link is added when the template leaves it out
  assert.match(e.text, /https:\/\/benchtalk\.app\/pay\/abc$/);
  assert.match(e.html, /See it and pay/);
});

test("a family due money back isn't told they owe", () => {
  const e = renderInvoiceEmail({ subject: null, body: null }, { ...data, lines: [{ label: "Settle-up", cents: -2000 }], totalCents: -2000, balanceCents: -2000 });
  assert.equal(e.subject, "U14 All Stars: invoice #7 for −$20.00");
  assert.match(e.text, /The team owes you \$20\.00/);
  assert.doesNotMatch(e.text, /You owe/);
  assert.match(e.html, /See your invoices/);
});

test("unknown placeholders stay as typed", () => {
  const e = renderInvoiceEmail({ subject: "{nope} {team}", body: "{nope}" }, data);
  assert.equal(e.subject, "{nope} U14 All Stars");
  assert.match(e.text, /^\{nope\}/);
});

test("saving the default stores nothing", () => {
  assert.deepEqual(cleanTemplate(DEFAULT_INVOICE_SUBJECT, DEFAULT_INVOICE_BODY), { subject: null, body: null });
  assert.deepEqual(cleanTemplate("  ", ""), { subject: null, body: null });
  assert.deepEqual(cleanTemplate("A\nB", "Hi\r\nthere"), { subject: "A B", body: "Hi\nthere" });
});

test("names and labels", () => {
  assert.equal(joinNames(["Ava", "Holden", "Jude"]), "Ava, Holden and Jude");
  assert.equal(invoiceLineLabel("Merch", "Jude Smith", true), "Merch (Jude)");
  assert.equal(invoiceLineLabel("Merch", "Jude Smith", false), "Merch");
});

test("the refundable part of a share is in proportion, never rounded up", () => {
  // The $400 referee deposit in a $1,100 tournament entry, on a $116 share
  const kickmas: RefundRule = { refundable: true, refundableCents: 40000, baseCents: 110000, settled: false };
  assert.equal(refundablePart(11600, kickmas), 4218);
  assert.equal(refundablePart(5800, kickmas), 2109);
  // A lowered share lowers it too
  assert.equal(refundablePart(-5800, kickmas), -2109);
  // All of it refundable
  assert.equal(refundablePart(11600, { ...kickmas, refundableCents: null }), 11600);
  // Nothing: not refundable, settled (refunds are in the settle-up), no total to go by, no rule
  assert.equal(refundablePart(11600, { ...kickmas, refundable: false }), 0);
  assert.equal(refundablePart(11600, { ...kickmas, settled: true }), 0);
  assert.equal(refundablePart(11600, { ...kickmas, baseCents: null }), 0);
  assert.equal(refundablePart(11600, undefined), 0);
  // Never more than the line
  assert.equal(refundablePart(11600, { ...kickmas, refundableCents: 200000 }), 11600);
  assert.equal(refundableTotal([{ refundableCents: 4218 }, { refundableCents: -5000 }]), 0);
  assert.equal(refundableTotal([{ refundableCents: 4218 }, {}, { refundableCents: 3080 }]), 7298);
});

test("the email shows what could come back, with the footnote", () => {
  const withRefund = { ...data, lines: [{ label: "Share of Quartz Hill Kickmas", cents: 11600, refundableCents: 4218 }, { label: "All-Star merch", cents: 3000 }], totalCents: 14600 };
  const email = renderInvoiceEmail({ subject: null, body: null }, withRefund);
  assert.match(email.text, /Share of Quartz Hill Kickmas: \$116\.00 \(\$42\.18 refundable\*\)/);
  assert.match(email.text, /All-Star merch: \$30\.00\n/);
  assert.match(email.text, /\*Up to \$42\.18 of this could come back to you later/);
  assert.match(email.html, /\$42\.18 refundable\*/);
  assert.match(email.html, /\*Up to \$42\.18 of this could come back/);
  // Nothing refundable: no footnote
  const plain = renderInvoiceEmail({ subject: null, body: null }, data);
  assert.doesNotMatch(plain.text, /refundable|come back to you later/);
});

test("refunds already given come off what could come back, oldest line first", () => {
  const lines = [
    { group: "kickmas|player:a", cents: 4218 },
    { group: "cup|player:a", cents: 3080 },
    { group: "kickmas|player:a", cents: 1000 }, // a later raise to the share
    { group: "kickmas|player:b", cents: -500 }, // a lowered share is left as it is
  ];
  const { parts, left } = lessRefunded(lines, new Map([["kickmas|player:a", 5000], ["kickmas|player:b", 300]]));
  assert.deepEqual(parts, [0, 3080, 218, -500]);
  assert.equal(left.get("kickmas|player:a"), 0);
  assert.equal(left.get("kickmas|player:b"), 300);
  // More refunded than was ever on the invoices: nothing left, and the rest carries over
  const more = lessRefunded([{ group: "g", cents: 100 }], new Map([["g", 250]]));
  assert.deepEqual(more.parts, [0]);
  assert.equal(more.left.get("g"), 150);
});

test("an adult team's Insert buttons name the player, with the same keys", () => {
  const adult = invoicePlaceholders("adult");
  assert.deepEqual(adult.map((p) => p.key), INVOICE_PLACEHOLDERS.map((p) => p.key));
  assert.equal(adult.find((p) => p.key === "family")?.label, "Player");
  assert.equal(adult.find((p) => p.key === "players")?.label, "First name");
  assert.equal(invoicePlaceholders("youth"), INVOICE_PLACEHOLDERS);
});
