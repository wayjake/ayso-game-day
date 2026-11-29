import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanVenmoNote,
  dmarcPassed,
  forwardAddress,
  invoiceNumbersIn,
  nameKey,
  parseForwardAddress,
  parseGmailForwardingConfirmation,
  parseVenmoPaymentEmail,
  parseZellePaymentEmail,
  refCodesIn,
  tidyName,
  venmoDmarcPassed,
  zelleBankFor,
} from "./payment-emails.ts";

// The shape of a real "paid you" email (Nov 2026), names and ids changed. Its
// text part is empty; everything is in the HTML.
const html = `<html><head><title>Pat Rivera paid you $356.00</title><style>.x{color:red}</style></head><body>
<span class="preheader" style="display:none">Pat Rivera paid you $356.00</span>
<p class="text-center secondary-text title" style="margin:0">Pat Rivera paid you</p>
<div class="amount-container"><div class="amount-container__text-high">$</div><div class="amount-container__amount-text">356</div><span style="display:none">.</span><div class="amount-container__text-high">00</div></div>
<p class="transaction-note secondary-text" style="margin:0;color:#6b6e76">U14+All+Stars+&middot;+invoice+#1</p>
<p class="text-center"><a class="venmo-button-v2" href="https://venmo.com/story/1?k=2">See transaction</a></p>
<h2 class="transaction-detail__title">Transaction details</h2>
<h3>Date</h3><p class="transaction-value">Nov 27, 2026</p>
<h3>Transaction ID</h3><p class="transaction-value">4739959702313630000</p>
<h3>Sent to</h3><p class="transaction-value"> @coach-sam </p>
</body></html>`;

test("reads a Venmo payment email", () => {
  const parsed = parseVenmoPaymentEmail({ subject: "Pat Rivera paid you $356.00", html, text: "" });
  assert.deepEqual(parsed, {
    payerName: "Pat Rivera",
    cents: 35600,
    note: "U14 All Stars · invoice #1",
    transactionId: "4739959702313630000",
    sentTo: "coach-sam",
    paidOn: "2026-11-27",
  });
});

test("amounts with commas, no cents, or a request", () => {
  assert.equal(parseVenmoPaymentEmail({ subject: "A B paid you $1,250.50", html: null, text: null })?.cents, 125050);
  assert.equal(parseVenmoPaymentEmail({ subject: "A B paid you $20", html: null, text: null })?.cents, 2000);
  assert.equal(parseVenmoPaymentEmail({ subject: "A B paid your $40.00 request", html: null, text: null })?.cents, 4000);
});

test("ignores anything that isn't money in", () => {
  for (const subject of ["You paid Pat Rivera $10.00", "Pat Rivera requests $10.00", "Your Venmo code is 123456", "Pat Rivera paid you $0.00", null]) {
    assert.equal(parseVenmoPaymentEmail({ subject, html, text: null }), null, String(subject));
  }
});

test("a note keeps real spaces and plus signs", () => {
  assert.equal(cleanVenmoNote("U14+All+Stars+·+invoice+#1"), "U14 All Stars · invoice #1");
  assert.equal(cleanVenmoNote("snacks + drinks"), "snacks + drinks");
  assert.equal(cleanVenmoNote("  Thunder · ref AB2CD  "), "Thunder · ref AB2CD");
});

test("finds invoice numbers and ref codes in a note", () => {
  assert.deepEqual(invoiceNumbersIn("U14 All Stars · invoice #3, #5"), [3, 5]);
  assert.deepEqual(invoiceNumbersIn("thanks!"), []);
  assert.deepEqual(invoiceNumbersIn(null), []);
  assert.deepEqual(refCodesIn("Thunder · ref ab2cd"), ["AB2CD"]);
  assert.deepEqual(refCodesIn("ref: XYZ23 and ref XYZ23"), ["XYZ23"]);
  // I, O, 0 and 1 aren't in ref codes
  assert.deepEqual(refCodesIn("ref ABCD1"), []);
});

test("forwarding addresses carry the provider and an account's token", () => {
  const token = "k7xm2pq9abcd";
  const address = forwardAddress("venmo", token, "benchtalk.app");
  assert.equal(address, "venmo-k7xm2pq9abcd@benchtalk.app");
  assert.deepEqual(parseForwardAddress("Venmo-K7XM2PQ9ABCD@BenchTalk.app", "benchtalk.app"), { provider: "venmo", token });
  assert.deepEqual(parseForwardAddress(forwardAddress("zelle", token, "benchtalk.app"), "benchtalk.app"), { provider: "zelle", token });
  assert.equal(parseForwardAddress(address, "other.app"), null);
  assert.equal(parseForwardAddress("venmo-short@benchtalk.app", "benchtalk.app"), null);
  assert.equal(parseForwardAddress("venmo-k7xm2pq9abc1@benchtalk.app", "benchtalk.app"), null);
  assert.equal(parseForwardAddress("paypal-k7xm2pq9abcd@benchtalk.app", "benchtalk.app"), null);
});

test("reads Gmail's forwarding confirmation code", () => {
  assert.deepEqual(
    parseGmailForwardingConfirmation("(#123456789) Gmail Forwarding Confirmation - Receive Mail from coach@example.com", ""),
    { code: "123456789", from: "coach@example.com" }
  );
  assert.deepEqual(parseGmailForwardingConfirmation("Gmail Forwarding Confirmation", "Confirmation code: 987654321"), { code: "987654321", from: null });
  assert.equal(parseGmailForwardingConfirmation("Pat Rivera paid you $5.00", ""), null);
});

test("trusts Resend's DMARC result for venmo.com only", () => {
  const resend = "receive.forge.rmta.net;\n\tspf=fail smtp.mailfrom=gmail.com;\n\tdkim=pass header.d=venmo.com;\n\tdmarc=pass header.from=venmo.com";
  assert.equal(venmoDmarcPassed({ dmarc: "pass" }, null), true);
  assert.equal(venmoDmarcPassed({ dmarc: "fail" }, { "Authentication-Results": resend }), false);
  assert.equal(venmoDmarcPassed(null, { "Authentication-Results": resend }), true);
  assert.equal(venmoDmarcPassed(null, { "authentication-results": [resend] }), true);
  // Someone else's DMARC, a failed one, or two of Resend's (one forged): not trusted
  assert.equal(venmoDmarcPassed(null, { "Authentication-Results": resend.replace("header.from=venmo.com", "header.from=evil.com") }), false);
  assert.equal(venmoDmarcPassed(null, { "Authentication-Results": resend.replace("dmarc=pass", "dmarc=fail") }), false);
  assert.equal(venmoDmarcPassed(null, { "Authentication-Results": [resend, resend] }), false);
  assert.equal(venmoDmarcPassed(null, { "Authentication-Results": "mx.evil.com; dmarc=pass header.from=venmo.com" }), false);
  assert.equal(venmoDmarcPassed(null, null), false);
});

test("checks DMARC for any domain, subdomains included, lookalikes not", () => {
  const resend = (from: string) => `receive.forge.rmta.net; dkim=pass header.d=${from}; dmarc=pass header.from=${from}`;
  assert.equal(dmarcPassed("wellsfargo.com", null, { "Authentication-Results": resend("notify.wellsfargo.com") }), true);
  assert.equal(dmarcPassed("wellsfargo.com", null, { "Authentication-Results": resend("wellsfargo.com") }), true);
  assert.equal(dmarcPassed("wellsfargo.com", null, { "Authentication-Results": resend("wellsfargo.com.evil.io") }), false);
  assert.equal(dmarcPassed("wellsfargo.com", null, { "Authentication-Results": resend("notwellsfargo.com") }), false);
  assert.equal(venmoDmarcPassed(null, { "Authentication-Results": resend("venmo.com.evil.io") }), false);
});

// The shape of a real Wells Fargo "You received money with Zelle(R)" email
// (2026), trimmed, names and numbers changed. Everything is in the HTML.
const wellsFargoHtml = `<!DOCTYPE HTML>\r\n<html lang="en"><base href="https://static.wellsfargo.com/messagecenter/static"/>
<head><title>Wells Fargo Alert</title><style>.bodycontentarea p {text-align: left;}</style><!--[if gte mso 9]><xml><o:AllowPNG/></xml><![endif]--></head>
<body><table id="messageContainer"><tr><td><table id="logoWidget"><tr><td><a href="https://www.wellsfargo.com"><img alt="Wells Fargo home page" /></a></td></tr></table></td></tr>
<tr><td><table id="headerWidget"><tr><td><img src="https://static.wellsfargo.com/x/Zelle_Received_Money.png" alt=""></td></tr>
<tr><td style="text-align: center; padding:0;">
\t\t\t\t\t\t\t<h1 style="font-size: 40px;">\r\n\t\t\t\t\t\t\t\tPAT O'RIVERA sent you $1,234.56</h1>
</td></tr></table></td></tr>
<tr><td><table><tr><!--[if mso]><td style="padding:16px 0 0 0;"><![endif]--><!--[if !mso]><!--><td style=" padding:0;"><!--<![endif]-->
<div class="bodycontentarea"><p>Date: <strong>04/08/2026</strong></p></div></td></tr></table></td></tr>
<tr><td><table><tr><td style=" padding:0;"><div class="bodycontentarea"><p>Confirmation: <strong>WFCT0ABCD123</strong></p></div></td></tr></table></td></tr>
MEMO
<tr><td><div class="bodycontentarea"><p  >We deposited the money into your Wells Fargo account.</p></div></td></tr>
<tr><td><a href="https://connect.secure.wellsfargo.com/auth/login/ulink" class="primary_cta_button">Go to accounts</a></td></tr>
<tr><td><div class="footercontentarea"><p>Enrollment with Zelle<sup>&reg;</sup> through Wells Fargo Online<sup>&reg;</sup> is required.</p></div></td></tr>
<tr><td><div class="footercontentarea"><p>00000000-1111-2222-3333-444444444444  6334</p></div></td></tr>
</table></body><img src="https://ort.wellsfargo.com/openratetracking/alertsemail?uow_id=x" height="1" width="1" alt="" /></html>`;

test("reads a Wells Fargo Zelle email", () => {
  const html = wellsFargoHtml.replace("MEMO", "");
  assert.deepEqual(parseZellePaymentEmail({ subject: "You received money with Zelle(R)", html, text: null }), {
    payerName: "Pat O'Rivera",
    cents: 123456,
    note: null,
    transactionId: "WFCT0ABCD123",
    sentTo: null,
    paidOn: "2026-04-08",
  });
});

test("a Zelle memo is the note", () => {
  const html = wellsFargoHtml.replace(
    "MEMO",
    `<tr><td><div class="bodycontentarea"><p>Memo: <strong>Thunder &middot; invoice #12</strong></p></div></td></tr>`
  );
  const parsed = parseZellePaymentEmail({ subject: "You received money with Zelle(R)", html, text: null });
  assert.equal(parsed?.note, "Thunder · invoice #12");
  assert.deepEqual(invoiceNumbersIn(parsed!.note), [12]);
});

test("reads the text part when there's no HTML", () => {
  const text = "Wells Fargo Alert\n| # PAT RIVERA sent you $85.00 |\n| Date: 11/27/2026 |\n| Confirmation: WFCT0ZZZZ999 |\n| Memo: ref AB2CD |\n| Enrollment with Zelle® is required. |";
  assert.deepEqual(parseZellePaymentEmail({ subject: "You received money with Zelle(R)", html: null, text }), {
    payerName: "Pat Rivera",
    cents: 8500,
    note: "ref AB2CD",
    transactionId: "WFCT0ZZZZ999",
    sentTo: null,
    paidOn: "2026-11-27",
  });
});

test("ignores Zelle emails that aren't money in", () => {
  const sent = "Wells Fargo Alert\n| # You sent $100.00 to PAT RIVERA |\n| Date: 08/20/2026 |\n| Confirmation: WFCT22KBCZYR |\n| See Zelle® Activity |";
  assert.equal(parseZellePaymentEmail({ subject: "You sent money with Zelle", html: null, text: sent }), null);
  assert.equal(parseZellePaymentEmail({ subject: "You added a Zelle recipient", html: null, text: "You added PAT RIVERA. Zelle" }), null);
  assert.equal(parseZellePaymentEmail({ subject: "You've successfully enrolled your account with Zelle(R)", html: null, text: "Zelle" }), null);
  // Not about Zelle at all, or no amount
  assert.equal(parseZellePaymentEmail({ subject: "Hi", html: null, text: "Pat sent you $5.00" }), null);
  assert.equal(parseZellePaymentEmail({ subject: "You received money with Zelle(R)", html: null, text: "Pat sent you $0.00" }), null);
});

test("knows Wells Fargo by its sender", () => {
  assert.equal(zelleBankFor("alerts@notify.wellsfargo.com")?.key, "wellsfargo");
  assert.equal(zelleBankFor("ALERTS@WELLSFARGO.COM")?.key, "wellsfargo");
  assert.equal(zelleBankFor("alerts@wellsfargo.com.evil.io"), null);
  assert.equal(zelleBankFor("alerts@notwellsfargo.com"), null);
});

test("names: tidied from capitals, compared without case, order or punctuation", () => {
  assert.equal(tidyName("PAT O'RIVERA-SMITH"), "Pat O'Rivera-Smith");
  assert.equal(tidyName("Pat McRivera"), "Pat McRivera");
  assert.equal(nameKey("RIVERA, PAT"), nameKey("Pat Rivera"));
  assert.equal(nameKey("José  Núñez"), nameKey("JOSE NUNEZ"));
  assert.equal(nameKey("Pat O'Rivera"), nameKey("pat orivera"));
  assert.notEqual(nameKey("Pat Rivera"), nameKey("Pat Rivera Jr"));
});
