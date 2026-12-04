// Finds links in plain text (chat messages), so the page can show them as
// anchors without anyone typing HTML: full URLs (http, https), "www." ones,
// bare domains on common endings ("signupgenius.com/go/abc"), and email
// addresses (mailto). Pure, unit tested in linkify.test.ts.
//
// No lookbehind in the pattern: older iOS Safari can't parse it, and a syntax
// error there would break the whole chat. The character before a match is
// checked by hand instead.

export type TextPart = { kind: "text"; text: string } | { kind: "link"; text: string; href: string };

// Bare domains only link on these endings, so "e.g." or "3.5" stay text.
// Anything else still links when written with http(s):// or www.
const BARE_TLDS = "com|org|net|edu|gov|io|app|co|us|info|ly|gl|ca|tv|ai|dev|club|soccer";

const PATTERN = new RegExp(
  [
    // Email
    String.raw`[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}`,
    // http(s)://...
    String.raw`https?:\/\/[^\s<>"]+`,
    // www....
    String.raw`www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s<>"]*`,
    // bare domain with a known ending, optional path
    String.raw`[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.(?:${BARE_TLDS})(?![a-z0-9-])(?:[/?#][^\s<>"]*)?`,
  ].join("|"),
  "gi"
);

// A link never starts in the middle of a word, path or address
const BAD_BEFORE = /[a-z0-9@./_%+-]/i;

const TRAILING = /[.,;:!?'"*]$/;
const CLOSERS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

// Drop punctuation that ends the sentence rather than the link: "see x.com."
// and "(x.com/a)" give x.com and x.com/a, but "wiki/Foo_(bar)" keeps its ")".
function trimEnd(s: string): string {
  for (;;) {
    const last = s[s.length - 1];
    if (TRAILING.test(s)) {
      s = s.slice(0, -1);
    } else if (last in CLOSERS) {
      const open = CLOSERS[last];
      const opens = s.split(open).length - 1;
      const closes = s.split(last).length - 1;
      if (closes > opens) s = s.slice(0, -1);
      else return s;
    } else {
      return s;
    }
  }
}

function hrefFor(text: string): string | null {
  if (/^https?:\/\//i.test(text)) {
    // Something has to follow the scheme
    return /^https?:\/\/[a-z0-9[]/i.test(text) ? text : null;
  }
  if (!/^www\./i.test(text) && !text.includes("/") && /^[^@\s]+@[^@\s]+$/.test(text)) return `mailto:${text}`;
  return `https://${text}`;
}

export function linkify(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  PATTERN.lastIndex = 0;
  for (let m = PATTERN.exec(text); m; m = PATTERN.exec(text)) {
    const start = m.index;
    const before = start > 0 ? text[start - 1] : "";
    const raw = trimEnd(m[0]);
    const href = raw && !(before && BAD_BEFORE.test(before)) ? hrefFor(raw) : null;
    if (!href) {
      // Not a link here; try again one character on
      PATTERN.lastIndex = start + 1;
      continue;
    }
    if (start > last) parts.push({ kind: "text", text: text.slice(last, start) });
    parts.push({ kind: "link", text: raw, href });
    last = start + raw.length;
    PATTERN.lastIndex = last;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}

// Whether a link points into the app itself, so the page can open it in place
// (the installed app on iPhone doesn't share sign-in with Safari)
export function samePageOrigin(href: string, origin: string): string | null {
  try {
    const url = new URL(href);
    return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : null;
  } catch {
    return null;
  }
}
