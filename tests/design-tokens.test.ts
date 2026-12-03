import test from "node:test";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { contrastRatio } from "@/lib/contrast";
import { colors, easyColors, cssVar, TEXT_PAIRS, UI_PAIRS, type ColorToken } from "@/lib/design-tokens";

const css = readFileSync("app/globals.css", "utf8");
const block = (selector: string) => css.match(new RegExp(`${selector.replace(/[[\]]/g, "\\$&")}\\s*\\{([^}]*)\\}`))![1];
const vars = (body: string) => Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{3,6})\s*;/g)].map((m) => [m[1], m[2].toUpperCase()]));

test("contrast ratio", () => {
  assert.equal(Math.round(contrastRatio("#FFFFFF", "#000000") * 10) / 10, 21);
  assert.equal(Math.round(contrastRatio("#020817", "#FFFFFF") * 10) / 10, 20);
  assert.throws(() => contrastRatio("pink", "#fff"));
});

test("globals.css and design-tokens.ts hold the same colors", () => {
  const root = vars(block(":root")), easy = vars(block("[data-easy]"));
  for (const [token, hex] of Object.entries(colors)) assert.equal(root[cssVar[token as ColorToken]], hex.toUpperCase(), token);
  for (const [token, hex] of Object.entries(easyColors)) assert.equal(easy[cssVar[token as ColorToken]], hex!.toUpperCase(), token);
  assert.deepEqual(Object.keys(easy).sort(), Object.keys(easyColors).map((t) => cssVar[t as ColorToken]).sort());
});

test("text is AA in normal mode and AAA in easy mode; borders and focus 3:1", () => {
  const easy = { ...colors, ...easyColors };
  for (const [fg, bg] of TEXT_PAIRS) {
    assert.ok(contrastRatio(colors[fg], colors[bg]) >= 4.5, `${fg} on ${bg}`);
    assert.ok(contrastRatio(easy[fg], easy[bg]) >= 7, `easy ${fg} on ${bg}`);
  }
  for (const [fg, bg] of UI_PAIRS) for (const set of [colors, easy]) assert.ok(contrastRatio(set[fg], set[bg]) >= 3, `${fg} on ${bg}`);
});

test("easy mode scales the root, floors small text at 18px and raises tap targets to 56px", () => {
  const e = block("[data-easy]");
  assert.match(e, /font-size:\s*125%/);
  assert.match(e, /--text-xs:\s*0\.9rem/);
  assert.match(e, /--text-sm:\s*0\.9rem/);
  assert.match(e, /--tap:\s*2\.8rem/);
  assert.match(block(":root"), /--tap:\s*2\.75rem/);
});

const FORBIDDEN: [string, RegExp][] = [
  ["hex color", /#[0-9a-fA-F]{3,8}\b/],
  ["rgb/hsl color", /\b(?:rgba?|hsla?)\(/],
  ["palette class", /\b(?:text|bg|border|ring|fill|stroke|from|via|to|outline|decoration|divide|placeholder|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b/],
  ["arbitrary size or color", /\b(?:text|bg|border|fill|stroke|rounded(?:-\w+)?)-\[/],
  ["shadow other than overlay", /\b(?:drop-)?shadow(?:-(?:xs|sm|md|lg|xl|2xl|inner|none))?\b(?!-)/]
];
const EXEMPT = ["components/ui/chart.tsx"]; // its selectors match Recharts' own default stroke colors
// Only the original game cards (restored verbatim, owner decision 2026-12-03) stay on the old classes.
const KNOWN_OFFENDERS: string[] = [
  // owner 2026-12-03: old cards restored verbatim
  "components/game-card/base-game-card.tsx",
  "components/game-card/info-game-card.tsx",
  "components/game-card/player-game-card.tsx"
];
const files = [...globSync("{app,components}/**/*.tsx"), "lib/clerk-appearance.ts"].filter((f) => !EXEMPT.includes(f));
const offends = (f: string) => FORBIDDEN.filter(([, re]) => re.test(readFileSync(f, "utf8"))).map(([n]) => n);

test("no colors, font sizes or shadows outside the tokens", () => {
  for (const f of files) if (!KNOWN_OFFENDERS.includes(f)) assert.deepEqual(offends(f), [], f);
});
test("the known-offender list only shrinks", () => {
  for (const f of KNOWN_OFFENDERS) assert.notDeepEqual(offends(f), [], `${f} is clean: remove it from KNOWN_OFFENDERS`);
});

// The welcome offer is two side-by-side previews on purpose: each is drawn at the size it stands for.
const SIDE_BY_SIDE = ["components/easy-mode/easy-mode-offer.tsx"];
test("every multi-column grid goes to one column in easy mode", () => {
  for (const f of globSync("{app,components}/**/*.tsx"))
    if (!f.includes("game-card/") && !SIDE_BY_SIDE.includes(f))
      for (const lit of readFileSync(f, "utf8").match(/(["'`])(?:(?!\1).)*\bgrid-cols-[2-9]\b(?:(?!\1).)*\1/g) ?? [])
        assert.match(lit, /\beasy:grid-cols-1\b|\beasy:hidden\b/, `${f}: ${lit}`);
});
test("no icon-only button size", () => {
  assert.doesNotMatch(readFileSync("components/ui/button.tsx", "utf8"), /\bicon:/);
});
test("nothing is marked data-secondary any more", () => {
  for (const f of files) assert.doesNotMatch(readFileSync(f, "utf8"), /data-secondary/, f);
});
