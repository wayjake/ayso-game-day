import { test } from "node:test";
import assert from "node:assert/strict";
import { linkify, samePageOrigin, type TextPart } from "./linkify.ts";

// The links found, as [text, href]
const links = (s: string) => linkify(s).flatMap((p) => (p.kind === "link" ? [[p.text, p.href]] : []));
// Joining every part gives back the message exactly
const joined = (parts: TextPart[]) => parts.map((p) => p.text).join("");

test("full URLs link as written", () => {
  assert.deepEqual(links("Sign up here https://www.signupgenius.com/go/10C0A48 thanks"), [
    ["https://www.signupgenius.com/go/10C0A48", "https://www.signupgenius.com/go/10C0A48"],
  ]);
  assert.deepEqual(links("http://example.org/a?b=1&c=2#top"), [["http://example.org/a?b=1&c=2#top", "http://example.org/a?b=1&c=2#top"]]);
  assert.deepEqual(links("HTTPS://Example.com"), [["HTTPS://Example.com", "HTTPS://Example.com"]]);
});

test("www and bare domains get https", () => {
  assert.deepEqual(links("see www.ayso.org"), [["www.ayso.org", "https://www.ayso.org"]]);
  assert.deepEqual(links("fields at ayso.org/fields today"), [["ayso.org/fields", "https://ayso.org/fields"]]);
  assert.deepEqual(links("bit.ly/abc"), [["bit.ly/abc", "https://bit.ly/abc"]]);
  assert.deepEqual(links("www.example.de/x"), [["www.example.de/x", "https://www.example.de/x"]]);
});

test("emails become mailto links", () => {
  assert.deepEqual(links("email coach.smith+team@gmail.com please"), [["coach.smith+team@gmail.com", "mailto:coach.smith+team@gmail.com"]]);
  assert.deepEqual(links("Reach me: a@b.co."), [["a@b.co", "mailto:a@b.co"]]);
});

test("sentence punctuation stays outside the link", () => {
  assert.deepEqual(links("Go to ayso.org."), [["ayso.org", "https://ayso.org"]]);
  assert.deepEqual(links("Is it https://x.com/a?"), [["https://x.com/a", "https://x.com/a"]]);
  assert.deepEqual(links("(see https://x.com/a)"), [["https://x.com/a", "https://x.com/a"]]);
  assert.deepEqual(links('"https://x.com/a",'), [["https://x.com/a", "https://x.com/a"]]);
  assert.deepEqual(links("https://en.wikipedia.org/wiki/Foo_(bar)"), [
    ["https://en.wikipedia.org/wiki/Foo_(bar)", "https://en.wikipedia.org/wiki/Foo_(bar)"],
  ]);
  assert.deepEqual(links("(https://en.wikipedia.org/wiki/Foo_(bar))."), [
    ["https://en.wikipedia.org/wiki/Foo_(bar)", "https://en.wikipedia.org/wiki/Foo_(bar)"],
  ]);
});

test("ordinary text isn't a link", () => {
  for (const s of [
    "Bring water, e.g. two bottles",
    "Score was 3.5 to 2",
    "Game at 9.30am",
    "U.S. Open",
    "file_name.com",
    "report.pdf",
    "ok.so what time",
    "No practice.Soccer camp Friday",
    "Bring a ball.App says 5pm",
    "Thanks.Us too",
    "see you.Info below",
    "https://",
    "https:// nothing",
    "x@y",
    "",
  ]) {
    assert.deepEqual(links(s), [], s);
  }
});

test("a domain inside a word, path or address isn't a second link", () => {
  assert.deepEqual(links("jake@team.com"), [["jake@team.com", "mailto:jake@team.com"]]);
  assert.deepEqual(links("https://a.com/x/b.com"), [["https://a.com/x/b.com", "https://a.com/x/b.com"]]);
  assert.deepEqual(links("foohttps://x.com"), []);
});

test("a capital ending still links with a path, or with www", () => {
  assert.deepEqual(links("Go to BenchTalk.App/join"), [["BenchTalk.App/join", "https://BenchTalk.App/join"]]);
  assert.deepEqual(links("www.AYSO.Org"), [["www.AYSO.Org", "https://www.AYSO.Org"]]);
  assert.deepEqual(links("benchtalk.app"), [["benchtalk.app", "https://benchtalk.app"]]);
});

test("long unbroken text stays fast", () => {
  for (const s of ["a".repeat(50_000), "a.".repeat(25_000), "a-".repeat(25_000), "(a".repeat(25_000), "a@".repeat(25_000), "https://" + "a".repeat(50_000)]) {
    const start = performance.now();
    joined(linkify(s));
    assert.ok(performance.now() - start < 200, `${s.slice(0, 4)}… took too long`);
  }
});

test("several links and line breaks", () => {
  const text = "Two links:\nhttps://a.com\nand b.org, then c@d.com";
  const parts = linkify(text);
  assert.equal(joined(parts), text);
  assert.deepEqual(links(text), [
    ["https://a.com", "https://a.com"],
    ["b.org", "https://b.org"],
    ["c@d.com", "mailto:c@d.com"],
  ]);
});

test("the parts always rebuild the text", () => {
  for (const s of ["", "plain", "a https://x.com b", "x.com.", "((x.com))", "www.a.com/b) c.", "a@b.com,x.org;y"]) {
    assert.equal(joined(linkify(s)), s, s);
  }
  assert.deepEqual(linkify("plain"), [{ kind: "text", text: "plain" }]);
});

test("same-origin links open in place", () => {
  assert.equal(samePageOrigin("https://benchtalk.app/family/todo?x=1#a", "https://benchtalk.app"), "/family/todo?x=1#a");
  assert.equal(samePageOrigin("https://other.com/a", "https://benchtalk.app"), null);
  assert.equal(samePageOrigin("mailto:a@b.com", "https://benchtalk.app"), null);
  assert.equal(samePageOrigin("not a url", "https://benchtalk.app"), null);
  assert.equal(samePageOrigin("https://benchtalk.app/cal/abc.ics", "https://benchtalk.app"), null);
  assert.equal(samePageOrigin("https://benchtalk.app/api/feed", "https://benchtalk.app"), null);
});
