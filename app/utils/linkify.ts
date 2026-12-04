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
  "iy" // sticky: matches only where it's told to start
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
  // A bare domain with nothing after it must end in lowercase, so a missing
  // space ("No practice.Soccer camp", "Thanks.Us too") stays text
  if (!/^www\./i.test(text) && !/[/?#]/.test(text) && /[A-Z]/.test(text.slice(text.lastIndexOf(".") + 1))) return null;
  return `https://${text}`;
}

export function linkify(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  let i = 0;
  while (i < text.length) {
    // Only try where a link could start, which also keeps long unbroken
    // strings linear rather than rescanning from every character
    if (i > 0 && BAD_BEFORE.test(text[i - 1])) {
      i++;
      continue;
    }
    PATTERN.lastIndex = i;
    const m = PATTERN.exec(text);
    const raw = m ? trimEnd(m[0]) : "";
    const href = raw ? hrefFor(raw) : null;
    if (!href) {
      i++;
      continue;
    }
    if (i > last) parts.push({ kind: "text", text: text.slice(last, i) });
    parts.push({ kind: "link", text: raw, href });
    i = last = i + raw.length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}

// Whether a link points into the app itself, so the page can open it in place
// (the installed app on iPhone doesn't share sign-in with Safari)
export function samePageOrigin(href: string, origin: string): string | null {
  try {
    const url = new URL(href);
    if (url.origin !== origin) return null;
    // Files and APIs (a calendar feed, /api/...) aren't pages: open them normally
    if (url.pathname.startsWith("/api/") || /\.[a-z0-9]+$/i.test(url.pathname)) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
