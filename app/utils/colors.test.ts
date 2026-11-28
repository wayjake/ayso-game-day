// The design guide's rule (docs/design-system/color-guide.md, "Before a screen ships"):
// every color in a component is a token name from app/app.css, never a hex value or a
// stock Tailwind color (slate-, sky-, ...). Emails write hex, but only from email-colors.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const APP = join(import.meta.dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(e.name) && !e.name.endsWith(".test.ts") ? [path] : [];
  });
}

const files = sourceFiles(APP).map((path) => ({ name: relative(APP, path), text: readFileSync(path, "utf8") }));

// Hex values that are allowed where they are, each for a reason the guide gives
const HEX_ALLOWED: Record<string, string> = {
  "utils/email-colors.ts": "the email palette: tokens written out for mail clients",
  "root.tsx": "theme-color meta tag, which can't read CSS (white, to match the top bar)",
  "components/InstallSheet.tsx": "Safari's system blue on the Share and Add glyphs",
  "utils/media-derivatives.client.ts": "white behind transparent images when making JPEGs, not a UI color",
};

const STOCK =
  /\b(?:bg|text|border|ring|from|via|to|fill|stroke|outline|divide|decoration|accent|caret|placeholder|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
const HEX = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b(?![-\w])/g;

test("no stock Tailwind colors: use the token names from app.css", () => {
  const found = files.flatMap((f) => [...f.text.matchAll(STOCK)].map((m) => `${f.name}: ${m[0]}`));
  assert.deepEqual(found, []);
});

test("no hex colors outside the email palette and the few allowed places", () => {
  const found = files
    .filter((f) => !(f.name in HEX_ALLOWED))
    .flatMap((f) =>
      f.text
        .split("\n")
        .flatMap((line, i) =>
          // A hex color in a style, class or attribute; "#1" invoice numbers and "#tag" anchors aren't colors
          [...line.matchAll(HEX)].filter((m) => /color|background|border|fill|stroke|style|\[#|"#|'#|: ?#/i.test(line)).map((m) => `${f.name}:${i + 1}: ${m[0]}`)
        )
    );
  assert.deepEqual(found, []);
});

test("email colors are the app's tokens", () => {
  const css = readFileSync(join(APP, "app.css"), "utf8");
  const token = (name: string) => css.match(new RegExp(`--color-${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1]?.toLowerCase();
  const palette = readFileSync(join(APP, "utils/email-colors.ts"), "utf8");
  const pairs: [string, string][] = [
    ["ink", "ink"],
    ["muted", "muted"],
    ["line", "line"],
    ["primary", "primary"],
    ["onPrimary", "on-primary"],
    ["primarySoft", "primary-soft"],
    ["primaryInk", "primary-ink"],
    ["canvas", "canvas"],
  ];
  for (const [key, name] of pairs) {
    const value = palette.match(new RegExp(`\\b${key}: "(#[0-9a-f]{6})"`))?.[1];
    assert.ok(value, `emailColors.${key} is missing`);
    assert.equal(value, token(name), `emailColors.${key} should match --color-${name}`);
  }
});
