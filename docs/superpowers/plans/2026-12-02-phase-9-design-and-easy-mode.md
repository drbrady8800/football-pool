# Phase 9.1 + 9.2 — One Look Everywhere and "Bigger Text and Buttons" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One set of design tokens and shared components that every page and state uses, documented in `docs/design.md`; the always-on basics for everyone; and a "Bigger text and buttons" setting (off by default) saved on the player's row, right from the first paint.

**Architecture:** Tokens live once in `app/globals.css` (raw values in `:root`, overrides in `[data-easy]`, exposed to Tailwind through `@theme`), mirrored in `lib/design-tokens.ts` for Clerk and for a test that checks contrast and the CSS/TS match. Easy mode is the `data-easy` attribute on `<html>`: it raises the root font size to 125%, floors small text at 18px, raises the tap-target token to 56px, darkens text tokens to AAA and enables an `easy:` variant (one column, folded detail). The root layout renders the attribute from `users.easy_mode` (players) or the `fp_easy` cookie (everyone else), so there is no flash.

**Tech Stack:** Next.js 16.4, React 19.3, TypeScript 7, Tailwind 4 (+tw-animate-css), shadcn/Radix, Clerk (`@clerk/nextjs` 7), TanStack Query 5, Drizzle 0.45 on `pg`, `node:test` through `tsx`. No new dependencies.

**Spec:** `docs/v2-plan.md`, "Phase 9" items 9.1 and 9.2; "Suggested order" ("9.1 tokens before or with the UI plan so later phases build on them … 9.2's always-on rules apply to every phase from now on; the setting itself comes after 9.1"); ground rules; owner decisions. Related plans: `2026-11-29-phase-2-data-model.md` (merged first), `2026-11-29-independent-ui.md` (amended for this plan), `2026-12-02-phase-9-mock-season.md`.

## Global Constraints

- **Two parts, two branches.** Part A (Tasks 1–2) merges **before** the independent UI plan starts; the UI plan then builds on its tokens and components. Part B (Tasks 3–7) starts after the UI plan merges. Both need Phase 2 on `main`.
- Spec 9.1: "one set of design tokens in `app/globals.css` (colors, type scale, spacing, radius, shadows) and shared shadcn components; every page and state (loading, empty, error, locked, signed-out) uses them; remove one-off hex values, ad-hoc font sizes and duplicate card/button variants … Clerk's `lib/clerk-appearance.ts` reads the same tokens. A short `docs/design.md` lists the tokens and when to use each." Check: "a grep finds no colors or font sizes outside the tokens; every page screenshotted at 375 and 1280px side by side looks like one app."
- Spec 9.2, **always on, for everyone:** "WCAG AA contrast; plain words on every button and label ("Save my picks", not an icon alone); no hover-only or gesture-only actions; "Saved" after every change; plain-language errors that say what to do next; the pick deadline as a countdown (no date and time needed); works at 200% browser zoom."
- Spec 9.2, **the setting adds:** "body text 20px (never below 18px), tap targets at least 56px with more space between them, AAA contrast for text, one column on every screen, and secondary detail (charts, extra stats) folded behind a "More" button. Built on the 9.1 tokens (a `data-easy` attribute on `<html>` scales them), so no page needs its own version."
- Spec 9.2, **stored:** "`users.easy_mode boolean NOT NULL DEFAULT false` … read by the dashboard layout so the first paint is already right (no flash). Switched in one place: a "Bigger text and buttons" item in the account menu, plus a one-time offer on `/welcome` after choosing a player. Signed-out visitors … can switch it too; theirs lives in a cookie and is copied to the account on first sign-in." "The name shown is "Bigger text and buttons"; nothing in the UI calls it an age setting."
- **Frontend work (owner):** implementers invoke the `frontend-design` skill (Skill tool) before any UI step. The Design section below is final: use the skill to execute and critique from screenshots, not to choose another direction. Run `web-design-guidelines` where a task says so.
- Phase 1 rules: reads `withPublic`, a player's own write `withUser`, admin writes `withAdmin`; every handler `export const METHOD = withX(...)` and listed in `tests/route-access.test.ts` (`EXPECTED` is the authority); `email`, `isAdmin`, `clerkUserId` (and now `easyMode`) never reach another viewer.
- **Migrations:** `npx drizzle-kit generate --name easy-mode`; never hand-number. Generate on a branch containing the newest migration on `main`; if another phase's migration merges first, delete the unpushed one, rebase, generate again. Additive only (old code keeps working).
- Copy: sentence case, plain verbs, no middle dots, no `→` after link text, errors say what to do next and never apologize.
- "Light testing only": `node:test` for pure rules and the token checks; the rest by browser (playwright-cli skill) at 320, 375 and 1280px, `?year=2025` for real data and the Test season (`?year=2099`, mock plan) once it exists.
- **Execution:** each part in its own worktree with its own database in the shared docker container (Task 1 Step 1, Task 3 Step 1). Every step that writes to a database takes a `pg_dump` into the worktree's `.baseline/` first. Never print or commit values from `.env.local`.
- 2 spaces, no trailing commas; do not run `npm run prettier`. Every task ends with `npm test && npm run typecheck && npm run build` passing and a commit.

## Design (frontend-design pass; final)

Subject: a family's bowl pool, read on phones by people of every age, many older. Its world is the broadcast scorebug and team colors (the UI plan's direction, kept). Audience job: see where I stand, make my picks, without help.

**Palette** (raw tokens; every value is checked by `tests/design-tokens.test.ts`):

| Token | Normal | Easy | Tailwind | Use for | Never for |
|---|---|---|---|---|---|
| `--ink` | `#020817` | same | `text-ink`, `bg-ink`, `foreground`, `primary` text on light | body text, active nav fill, selected segment | large fills except the active state |
| `--ink-muted` | `#475569` | `#334155` | `text-muted-foreground` | secondary text (dates, captions) | anything the person must act on |
| `--paper` | `#FFFFFF` | same | `bg-background`, `bg-card`, `bg-popover` | cards, menus, inputs | page background |
| `--chalk` | `#F1F5F9` | same | `bg-chalk`, `bg-muted` | page background, quiet hover | text |
| `--pen` | `#1F3FA0` | same | `bg-primary`, `text-pen`, `ring` | primary buttons, links, focus ring | status (won/lost) |
| `--pen-ink` | `#FFFFFF` | same | `text-primary-foreground` | text on pen and miss fills | |
| `--goldenrod` | `#F4C542` | same | `bg-goldenrod` | stake chip (`PointsMarker`), active-nav edge | text, borders |
| `--turf` | `#15803D` | `#14532D` | `text-turf`, `bg-turf`, `success` | won, saved | buttons |
| `--miss` | `#B91C1C` | `#991B1B` | `text-miss`, `bg-miss`, `destructive` | lost, errors, destructive buttons | |
| `--drained` / `--drained-ink` | `#E2E8F0` / `#334155` | same | `bg-drained`, `text-drained-foreground` | a pick that can no longer score; skeletons | |
| `--line` | `#E2E8F0` | same | `border-border` (default) | card edges, dividers | input borders |
| `--line-strong` | `#64748B` | `#475569` | `border-input` | input, select and outline-button borders (3:1) | text |
| `--scrim` | `rgb(2 8 23 / 0.6)` | same | `bg-scrim` | dialog and sheet overlay | |
| `--chart-1..5`, `--chart-muted` | UI plan values, `#CBD5E1` | same | chart strokes only | trend lines | text |

Team colors come from data (`teams.primary_color`) through inline `style`, never a literal.

**Type:** Sofia Sans Extra Condensed 700/800 as `font-display` (page titles, card titles, scores, team abbreviations, nav labels) because condensed numerals and capitals fit a 127px card; system sans for everything else. Scale (classic typographic steps, rem so easy mode scales it): `text-xs` 0.75 (12px: badges only, never a sentence), `text-sm` 0.875 (14), `text-base` 1 (16), `text-lg` 1.125 (18), `text-xl` 1.3125 (21), `text-2xl` 1.5 (24), `text-3xl` 2.25 (36), `text-4xl` 3 (48). Easy: root 125% (body 20px); `text-xs` and `text-sm` become 0.9rem (18px floor). Left-aligned throughout; lines under 75 characters (`max-w-prose` on paragraphs).

**Space, size, shape:** Tailwind's 4px spacing scale only (no arbitrary values). `--tap` 2.75rem (44px) normal, 2.8rem in easy (56px at the 20px root) via `tap-target` (min height and width); `--tap-gap` 0.5rem / 0.8rem (8 / 16px) via `gap-tap` between neighboring tap targets. Radius by role: `rounded-control` 0.5rem (buttons, inputs, selects; equals Clerk's), `rounded-card` 0.75rem (cards, dialogs, sheets, menus), `rounded-pill` (chips, avatars, player pills). Shadow: flat like a broadcast graphic: cards have a 1px `line` edge and no shadow; only floating layers (menus, popovers, dialogs, toasts) use `shadow-overlay` (`0 8px 24px rgb(2 8 23 / 0.16)`). Focus: 3px `pen` outline, 2px offset, on every focusable element. Motion: only in answer to a tap (the UI plan's `active:scale`), none under `prefers-reduced-motion`.

**The one bold move (easy mode):** on `/welcome` the offer is two literal previews side by side, each drawn at the size it stands for, so the choice explains itself without a word about age or eyesight.

**Critique applied:** the template default here is the shadcn slate kit (one radius everywhere, soft grey shadow under every card, `#64748B` muted text); changed to role-based radii, no card shadows, and a darker muted text, because `#64748B` on `chalk` is 4.4:1 and fails AA. Considered and rejected: a separate easy stylesheet per page (spec: "no page needs its own version").

## Deliberate deviations from the spec's wording

1. **`data-easy` is rendered by the root layout (`app/layout.tsx`), not the dashboard layout:** only the root layout renders `<html>`, and `/welcome` and `/sign-in` sit outside the dashboard group. It reads the same server-side viewer (`getViewer`, cached per request, so no extra query when the dashboard layout reads it too). Every route becomes dynamic; the dashboard already was.
2. **"Copied to the account on first sign-in"** = when the account first gets a player (the claim or "I'm new" on `/welcome`), because before that there is no row to write. After that the account wins over the cookie.

## Review Focus

1. A player signs in on a new phone (no cookie) with easy mode on in the database, or signs out leaving a cookie that differs: the first paint matches the account when signed in and the cookie when signed out; no flash in either. → Tasks 4, 5
2. Saving fails (offline, session expired → 401): the page goes back to the previous size and says what to do; nothing stays half-switched. → Task 5
3. Easy mode on a 320px phone: Radix portals (select, dialog, sheet, toasts) and Clerk's menu scale too (they live under `<html>`); no horizontal scroll; long player names wrap or truncate. → Task 7
4. A tampered or stale cookie (`fp_easy=yes`, `fp_easy=`, a 4KB value): treated as off, no error. → Task 4
5. Text on team-color fills in easy mode (team colors are data, not tokens; many mid-tones cannot reach 7:1 with black or white): in easy mode team rows are paper with ink text and a 6px team-color edge, the pick marked by a check and the words "Your pick". → Task 7

## File Structure

| File | Responsibility |
|---|---|
| `app/globals.css` | All tokens, `[data-easy]` overrides, `easy:` variant, `tap-target`/`gap-tap` utilities, focus and motion base rules |
| `lib/design-tokens.ts` (new) | The color tokens as TS (Clerk, tests) and the contrast pairs |
| `lib/contrast.ts` (new) | WCAG contrast ratio |
| `docs/design.md` (new) | Tokens, components, states and rules, short |
| `components/ui/*` | shadcn primitives re-skinned on tokens; duplicate variants removed |
| `components/states/*` (new) | `EmptyState`, `ErrorState`, `SignInPrompt`, `MoreDetails` |
| `lib/easy-mode.ts` (new) | Pure cookie and request rules |
| `lib/server/easy-mode.ts` (new) | `getEasyMode()` for the root layout |
| `components/easy-mode/*` (new) | Provider, header switch, `/welcome` offer |
| `app/api/me/easy-mode/route.ts` (new) | `PUT` the player's setting |
| `db/schema/users.ts`, one migration, `db/utils/pool-users.ts`, `lib/access.ts` | `easy_mode` column, read with the viewer, set on claim |
| `tests/design-tokens.test.ts`, `tests/easy-mode.test.ts`, `tests/route-access.test.ts` | Tests |

---

## Part A — before the UI plan

### Task 1: Tokens, `docs/design.md`, Clerk on the same tokens

**Files:**
- Create: `lib/design-tokens.ts`, `lib/contrast.ts`, `docs/design.md`
- Modify: `app/globals.css`, `lib/clerk-appearance.ts`, `app/layout.tsx`
- Test: `tests/design-tokens.test.ts`

**Interfaces:**
- Produces:

```ts
// lib/contrast.ts
contrastRatio(a: string, b: string): number            // WCAG 2.x; "#rgb" or "#rrggbb"; throws on anything else
// lib/design-tokens.ts
type ColorToken = "ink" | "inkMuted" | "paper" | "chalk" | "pen" | "penInk" | "goldenrod" | "turf" | "miss"
  | "drained" | "drainedInk" | "line" | "lineStrong";
const colors: Record<ColorToken, string>;               // Normal column of the Design table
const easyColors: Partial<Record<ColorToken, string>>;  // Easy column, only where it differs
const cssVar: Record<ColorToken, string>;               // "ink" -> "--ink", "inkMuted" -> "--ink-muted", …
const TEXT_PAIRS: [ColorToken, ColorToken][];            // text on background: AA normal, AAA easy
const UI_PAIRS: [ColorToken, ColorToken][];              // borders and focus on background: 3:1
// lib/clerk-appearance.ts
clerkAppearance(easy: boolean): NextClerkProviderProps["appearance"]   // replaces the constant
```

- Tailwind classes produced (the UI plan and later phases use exactly these): `font-display`; colors `ink`, `chalk`, `pen`, `goldenrod`, `turf`, `miss`, `drained`, `drained-foreground`, `scrim`, `chart-1`…`chart-5`, `chart-muted`, and the shadcn names (`background`, `foreground`, `primary`, `primary-foreground`, `muted`, `muted-foreground`, `accent`, `accent-foreground`, `card`, `popover`, `destructive`, `success`, `border`, `input`, `ring` and their `-foreground`s) mapped onto the raw tokens; `rounded-control`, `rounded-card`, `rounded-pill`; `shadow-overlay`; `tap-target`, `gap-tap`; variant `easy:`.

- [ ] **Step 1: Worktree and database** (from `/Users/declanbrady/Desktop/football-pool`, Phase 2 on `main`)

```bash
git worktree add .worktrees/v2-design-tokens -b v2-design-tokens main
cd .worktrees/v2-design-tokens && source ~/.nvm/nvm.sh && nvm use >/dev/null && npm ci
cp ../../.env.local .env.local
docker exec football-pool-postgres createdb -U admin fp_design_tokens
docker exec football-pool-postgres pg_dump -U admin verceldb | docker exec -i football-pool-postgres psql -q -U admin fp_design_tokens
sed -i '' 's#localhost:5433/verceldb#localhost:5433/fp_design_tokens#g' .env.local && grep -c 'localhost:5433/fp_design_tokens' .env.local
mkdir -p .baseline && npm run db:migrate
```

  `verceldb` is only read; the `grep -c` prints a count ≥ 1, never the file. If the mock plan has merged, `npm run db:seed-mock` too. Part A writes nothing else to the database. Take "before" screenshots now (playwright-cli, `npm run dev`) of `/`, `/games`, one `/games/<id>`, `/leaderboard`, one `/leaderboard/<id>`, `/trends`, `/admin`, `/welcome`, `/sign-in` at 375 and 1280px with `?year=2025` into `.baseline/shots-before/`.

- [ ] **Step 2: Write the failing tests** in `tests/design-tokens.test.ts`

```ts
const css = readFileSync("app/globals.css", "utf8");
const block = (selector: string) => css.match(new RegExp(`${selector.replace(/[[\]]/g, "\\$&")}\\s*\\{([^}]*)\\}`))![1];
const vars = (body: string) => Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{3,6})\s*;/g)].map((m) => [m[1], m[2].toUpperCase()]));

test("contrast ratio", () => {
  assert.equal(Math.round(contrastRatio("#FFFFFF", "#000000") * 10) / 10, 21);
  assert.equal(Math.round(contrastRatio("#020817", "#FFFFFF") * 10) / 10, 19.9);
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
```

  `TEXT_PAIRS`: ink, inkMuted, pen, turf, miss on paper and on chalk; drainedInk on drained; ink on goldenrod; penInk on pen and on miss. `UI_PAIRS`: lineStrong and pen on paper and on chalk.

  Add the ratchet test for raw values (spec: "a grep finds no colors or font sizes outside the tokens"):

```ts
const FORBIDDEN: [string, RegExp][] = [
  ["hex color", /#[0-9a-fA-F]{3,8}\b/],
  ["rgb/hsl color", /\b(?:rgba?|hsla?)\(/],
  ["palette class", /\b(?:text|bg|border|ring|fill|stroke|from|via|to|outline|decoration|divide|placeholder|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b/],
  ["arbitrary size or color", /\b(?:text|bg|border|fill|stroke|rounded(?:-\w+)?)-\[/],
  ["shadow other than overlay", /\b(?:drop-)?shadow(?:-(?:xs|sm|md|lg|xl|2xl|inner|none))?\b(?!-)/]
];
const EXEMPT = ["components/ui/chart.tsx"];  // its selectors match Recharts' own default stroke colors
const KNOWN_OFFENDERS: string[] = [/* filled in Step 4; Task 3 empties it */];
const files = [...globSync("{app,components}/**/*.tsx"), "lib/clerk-appearance.ts"].filter((f) => !EXEMPT.includes(f));
const offends = (f: string) => FORBIDDEN.filter(([, re]) => re.test(readFileSync(f, "utf8"))).map(([n]) => n);

test("no colors, font sizes or shadows outside the tokens", () => {
  for (const f of files) if (!KNOWN_OFFENDERS.includes(f)) assert.deepEqual(offends(f), [], f);
});
test("the known-offender list only shrinks", () => {
  for (const f of KNOWN_OFFENDERS) assert.notDeepEqual(offends(f), [], `${f} is clean: remove it from KNOWN_OFFENDERS`);
});
```

- [ ] **Step 3: Run.** `npm test` → FAIL, cannot find `@/lib/contrast`.

- [ ] **Step 4: Implement.**
  - `lib/contrast.ts`, `lib/design-tokens.ts` with the Design table's values.
  - `app/globals.css`: raw tokens in `:root` (hex, and `--tap`, `--tap-gap`, `--scrim`, chart values); `[data-easy]` block with `font-size: 125%`, the Easy column, `--text-xs`/`--text-sm: 0.9rem`, `--tap: 2.8rem`, `--tap-gap: 0.8rem`. Color mapping in `@theme inline` (`--color-ink: var(--ink)`, `--color-primary: var(--pen)`, `--color-muted-foreground: var(--ink-muted)`, … as in the Design table). Type scale, `--font-display: var(--font-sofia)`, `--radius-control/card/pill`, `--shadow-overlay` in a plain `@theme` (not `inline`: the `[data-easy]` overrides must reach the utilities through `var()`). Keep `--radius-sm/md/lg` pointing at `--radius-control` until Task 3. `@custom-variant easy (&:is([data-easy] *));` (`:is` carries the attribute's specificity, so `easy:grid-cols-1` beats `sm:grid-cols-2`). `@utility tap-target { min-height: var(--tap); min-width: var(--tap); }`, `@utility gap-tap { gap: var(--tap-gap); }`. Base: `:focus-visible { outline: 3px solid var(--pen); outline-offset: 2px; }`; reduced motion stops animations and transitions; the Tailwind-3 border default becomes `var(--line)`. Delete the HSL shadcn variables and the `.dark` block (no dark mode exists); replace any `hsl(var(--…))` in TSX with the token. Keep the Tailwind-3 gray/red/green overrides until Task 3 removes them.
  - `app/layout.tsx`: `sofia.variable` (from `lib/fonts.ts`, not a second instance) on `<html>`; `appearance={clerkAppearance(false)}` (Task 5 passes the real value).
  - `lib/clerk-appearance.ts`: every color from `colors`/`easyColors` (no literals); keep its 3:1 input-border override and focus ring, written with `colors.lineStrong`, `colors.pen`, `colors.miss`.
  - Fill `KNOWN_OFFENDERS` with exactly the files that fail now (sorted).
  - `docs/design.md` (under 150 lines): the Design table; type roles; spacing/tap/radius/shadow rules; the shared components and states (Task 2) with when to use each; "Easy mode" (what `data-easy` changes, the `easy:` variant, one column, `MoreDetails`, never hide a primary action); the 9.2 always-on checklist verbatim; copy rules; "Adding a value": a new color or size is added to `globals.css` and `lib/design-tokens.ts` with a contrast pair, never inline.

- [ ] **Step 5: Run.** `npm test && npm run typecheck && npm run build` → pass. Browser: the before-shots' pages at 375 and 1280 render with no unstyled element (any class that lost its color is a missed mapping: fix it); the sign-in page looks as before apart from muted text being darker.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: design tokens, docs/design.md, Clerk on the same tokens"`

---

### Task 2: Shared primitives and state components

**REQUIRED:** invoke `frontend-design` before writing UI code.

**Files:**
- Create: `components/states/{empty-state,error-state,sign-in-prompt}.tsx`
- Modify: `components/ui/{button,card,badge,input,select,dialog,sheet,dropdown-menu,tooltip,toast,toaster,skeleton,tabs,table,command}.tsx` and their callers where a removed variant was used; `docs/design.md`
- Test: `tests/design-tokens.test.ts` (these files leave `KNOWN_OFFENDERS`)

The pick countdown and the locked and "hidden until lock" states are Phase 5's `<LockCountdown>` and `<PicksHidden>`, and the pick form's saving state is Phase 6's status bar (both plans are written); this task does not build a second version. `docs/design.md` points to them.

**Interfaces:**
- Consumes: Task 1 classes; `signInHref` (`lib/access.ts`).
- Produces:

```ts
EmptyState({ title: string; href?: string; linkLabel?: string })    // same signature the UI plan expects
ErrorState({ message: string; onRetry?: () => void })                // role="alert"; "Try again" button when onRetry
SignInPrompt({ action: string })                                     // "Sign in to {action}." + Sign in button back to this page
Button variants: default | outline | ghost | destructive | link; sizes: default | compact | icon   // "secondary", "sm", "lg" removed
```

- [ ] **Step 1: Primitives on tokens.** Button: default = `bg-primary text-primary-foreground`, outline = `bg-background border border-input`, ghost, destructive = `bg-destructive`, link = `text-pen underline underline-offset-4`; all `rounded-control tap-target font-semibold`, `default` size `px-4`, `compact` `px-3`, `icon` square. Map callers: `secondary` → `outline`, `sm`/`lg` → `compact`/`default`. Card: `rounded-card border bg-card` with no shadow; `CardTitle` `font-display text-2xl`. Input and `SelectTrigger`: `tap-target rounded-control border-input text-base`. Dialog, sheet, dropdown, select content, tooltip, toast: `rounded-card shadow-overlay bg-popover`, overlays `bg-scrim`. Toasts stay 6 s; `success` and `destructive` variants on `turf`/`miss`. Skeleton: `bg-drained rounded-control motion-safe:animate-pulse`. Badge keeps `default`/`outline`/`success`/`destructive`, re-skinned. Remove every literal so these files leave `KNOWN_OFFENDERS`.
- [ ] **Step 2: State components** per the Interfaces, built from the primitives (`EmptyState`: one sentence in `text-lg`, optional `Button asChild` link; `ErrorState`: `miss` icon and the message). `docs/design.md` gets the "States" table: loading → `Skeleton` in the content's shape (never a spinner alone, never on a background refetch); empty → `EmptyState`; error → `ErrorState` with the `errorMessage()` text; locked and hidden-until-lock → Phase 5's `<LockCountdown>` / `<PicksHidden>`; signed out → `SignInPrompt`; after a change → a toast whose title starts with `Saved`, or Phase 6's status bar on the picks page; the deadline → Phase 5's `<LockCountdown>` (words only, no date or time).
- [ ] **Step 3: Verify.** `npm test && npm run typecheck && npm run build` → pass. Screenshots of the Task 1 pages at 375 and 1280 next to `.baseline/shots-before/`: the only differences are the new radii, flat cards, darker muted text, pen buttons and taller controls; nothing overflows at 320px.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "feat: shared primitives and state components on the tokens"`. Part A is done: open a PR, merge, then the UI plan starts.

---

## Part B — after the UI plan merges

### Task 3: One look on every page

**REQUIRED:** invoke `frontend-design` before writing UI code.

**Files:**
- Modify: every file in `KNOWN_OFFENDERS` at this point, every page or component that renders a loading, empty, error, locked or signed-out state its own way, `app/globals.css`, `tests/design-tokens.test.ts`, `docs/design.md`

- [ ] **Step 1: Worktree and database.** As Task 1 Step 1 with branch `v2-easy-mode` and database `fp_easy_mode`; if the mock plan has merged, `npm run db:seed-mock` there. Before-shots of every route (including `/predictions`, `/admin`, `/welcome`, `/sign-in`) at 375 and 1280 into `.baseline/shots-before/`.
- [ ] **Step 2: Sweep.** Replace every raw color, palette class, arbitrary size and stray shadow with the token for its role (Design table); team colors stay inline from data. Remove duplicate card and button looks (any `div` styled as a card → `Card`; any hand-rolled button → `Button`). Every loading, empty, error, locked and signed-out state uses Task 2's component.
- [ ] **Step 3: Close the door.** `KNOWN_OFFENDERS` becomes `[]` and the "only shrinks" test is deleted. In `@theme`: `--color-*: initial;` before the token colors (Tailwind's default palette no longer exists, so a stray `text-red-500` produces nothing and the test names it) and remove the Tailwind-3 gray/red/green overrides; `--radius-sm/md/lg` removed after moving their callers to the role names.
- [ ] **Step 4: Verify.** `npm test && npm run typecheck && npm run build` → pass. Spec check: screenshots of every route at 375 and 1280, laid side by side in one contact sheet (`.baseline/contact-375.png`, `.baseline/contact-1280.png`): one font pair, one card, one button style, one set of status colors. `git grep -nE "#[0-9a-fA-F]{6}" -- '*.tsx' ':!components/ui/chart.tsx'` → nothing.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "refactor: every page on the design tokens"`

---

### Task 4: `users.easy_mode`, its route and the cookie rules

**Files:**
- Create: `lib/easy-mode.ts`, `app/api/me/easy-mode/route.ts`, one generated migration
- Modify: `db/schema/users.ts`, `lib/access.ts` (`PoolUser`), `db/utils/pool-users.ts`, `app/api/onboarding/route.ts`, `tests/route-access.test.ts`, fixtures in `tests/access.test.ts`/`tests/guards.test.ts` that build a `PoolUser`
- Test: `tests/easy-mode.test.ts`

**Interfaces:**
- Produces:

```ts
// db/schema/users.ts
easyMode: boolean('easy_mode').notNull().default(false)
// lib/access.ts
type PoolUser = { …existing; easyMode: boolean }
// lib/easy-mode.ts (pure)
const EASY_COOKIE = "fp_easy";
parseEasyCookie(value: string | undefined): boolean                 // exactly "1" -> true
easyCookie(on: boolean): string                                     // `fp_easy=${on ? 1 : 0}; Path=/; Max-Age=31536000; SameSite=Lax`
resolveEasyMode(viewer: Viewer, cookie: string | undefined): boolean // player -> user.easyMode; else parseEasyCookie(cookie)
parseEasyModeBody(body: unknown): boolean | null                    // { on: boolean } and nothing else
// db/utils/pool-users.ts
setEasyMode(userId: string, on: boolean): Promise<void>
type LinkValues = { …existing; easyMode?: boolean }                 // claimPlayer/createPlayer write easy_mode = true only when true
// route
PUT /api/me/easy-mode  withUser  body { on: boolean } -> 200 { on }; 400 { error: "Send on: true or false.", code: "bad_request" };
                                 500 { error: "Couldn't save your text size. Try again.", code: "server_error" }
```

- [ ] **Step 1: Failing tests** in `tests/easy-mode.test.ts`

```ts
const player = (easyMode: boolean): Viewer => ({ state: "player", user: { id: "u", name: "A", email: null, isAdmin: false, clerkUserId: "c", easyMode } });
test("cookie: only exactly 1 is on", () => {
  assert.deepEqual(["1", "0", "", "yes", "true", " 1", "1".repeat(4096), undefined].map(parseEasyCookie),
    [true, false, false, false, false, false, false, false]);
  assert.equal(easyCookie(true), "fp_easy=1; Path=/; Max-Age=31536000; SameSite=Lax");
  assert.match(easyCookie(false), /^fp_easy=0;/);
});
test("a player's account wins over the cookie; everyone else uses the cookie", () => {
  assert.equal(resolveEasyMode(player(true), undefined), true);
  assert.equal(resolveEasyMode(player(false), "1"), false);
  assert.equal(resolveEasyMode({ state: "signed_out" }, "1"), true);
  assert.equal(resolveEasyMode({ state: "unlinked", clerkUserId: "c" }, "0"), false);
});
test("request body", () => {
  assert.deepEqual([{ on: true }, { on: false }, { on: "true" }, {}, null, [], { on: true, extra: 1 }].map(parseEasyModeBody),
    [true, false, null, null, null, null, null]);
});
```

  In `tests/route-access.test.ts` add `"me/easy-mode": { PUT: "withUser" }` to `EXPECTED`.

- [ ] **Step 2: Run.** `npm test` → FAIL (module missing; route table differs).
- [ ] **Step 3: Implement** `lib/easy-mode.ts`, the schema column, then `pg_dump` (`docker exec football-pool-postgres pg_dump -U admin fp_easy_mode > .baseline/before-easy-mode.sql`), `npx drizzle-kit generate --name easy-mode` (expect one `ALTER TABLE "users" ADD COLUMN "easy_mode" boolean DEFAULT false NOT NULL;`), `npm run db:migrate`. `findPoolUserByClerkId` selects `easyMode`; `setEasyMode` updates one row by id; the route parses with `parseEasyModeBody`, calls `setEasyMode(user.id, on)`, returns `{ on }`. In `app/api/onboarding/route.ts` read `request.cookies.get(EASY_COOKIE)?.value` and pass `easyMode: parseEasyCookie(…)` into the claim/create `LinkValues`. Admin and public user queries do not select `easy_mode`.
- [ ] **Step 4: Run.** `npm test && npm run typecheck` → pass. SQL: `SELECT count(*) FROM users WHERE easy_mode` → 0.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: users.easy_mode with a player route and cookie rules"`

---

### Task 5: First paint and the provider

**Files:**
- Create: `lib/server/easy-mode.ts`, `components/easy-mode/easy-mode-provider.tsx`, `lib/api/easy-mode.ts`
- Modify: `app/layout.tsx`, `lib/clerk-appearance.ts`

**Interfaces:**
- Consumes: Task 4; `getViewer` (cached per request); `apiFetch`, `ApiError`, `errorMessage` (`lib/api/client.ts`); `useToast`.
- Produces:

```ts
getEasyMode(): Promise<{ easy: boolean; canSave: boolean }>   // canSave = viewer is a player; viewer failure -> cookie only, canSave false
saveEasyMode(on: boolean): Promise<{ on: boolean }>          // PUT /api/me/easy-mode
EasyModeProvider({ initial: boolean; canSave: boolean; children })
useEasyMode(): { easy: boolean; setEasy: (on: boolean) => void; pending: boolean }
```

- [ ] **Step 1: Root layout.** `RootLayout` becomes `async`: `const { easy, canSave } = await getEasyMode()`; `<html lang="en" data-easy={easy ? "" : undefined} className={sofia.variable}>`; `ClerkProvider appearance={clerkAppearance(easy)}`; `EasyModeProvider` inside `QueryProvider`, around `YearProvider`.
- [ ] **Step 2: Provider.** `setEasy(on)`: set the attribute on `document.documentElement` and state at once; write `document.cookie = easyCookie(on)` (so signing out keeps the same look); if `canSave`, `saveEasyMode(on)` through `useMutation`; on success toast `Saved. Bigger text and buttons is on.` / `… is off.` and `router.refresh()` (Clerk's appearance follows); on failure put back the attribute, state and cookie and toast (destructive) `Couldn't save your text size. Check your connection and try again.` (401 → `errorMessage`'s sign-in text). Without `canSave`: cookie, toast, refresh.
- [ ] **Step 3: Clerk.** `clerkAppearance(true)` uses `easyColors` for muted text, danger and input borders.
- [ ] **Step 4: Verify** (playwright-cli, 375px; set the column and the cookie directly to stage each case; `pg_dump` first as in Task 4). For each: reload with the network throttled to "Slow 3G", screenshot the first frame and the settled page; both are the same size.
  - signed out, cookie `fp_easy=1` → big; cookie absent or `yes` → normal.
  - player with `easy_mode = true` in a fresh browser context (no cookie) → big; same player with `false` and a leftover `fp_easy=1` → normal.
  - toggle while signed in with the route forced to fail (DevTools offline) → back to the previous size with the error toast; the column unchanged.
  - `/sign-in` and `/welcome` follow the cookie too.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: easy mode from the first paint"`

---

### Task 6: The switch in the account menu, for signed-out visitors, and on `/welcome`

**REQUIRED:** invoke `frontend-design` before writing UI code.

**Files:**
- Create: `components/easy-mode/{easy-mode-toggle,easy-mode-offer}.tsx`
- Modify: `components/auth/header-user-button.tsx`, `app/(dashboard)/layout.tsx`, `components/navigation.tsx` (sheet footer), `components/auth/choose-player.tsx`, `app/welcome/page.tsx`

**Interfaces:**
- Consumes: `useEasyMode`, `saveEasyMode`, `easyCookie`, `parseEasyCookie`.
- Produces: `EasyModeToggle({ className?: string })` (a `Button variant="outline" size="compact"` with `aria-pressed`); `EasyModeOffer({ current: boolean; next: string })` (`next` = where `ChoosePlayer` would have navigated: `returnTo` today, `/continue?to=…` once Phase 6's 9.3 lands).

- [ ] **Step 1: Account menu** (players and signed-in accounts without a player). `HeaderUserButton` always renders `UserButton.MenuItems` with `UserButton.Action label={\`Bigger text and buttons: ${easy ? "on" : "off"}\`} labelIcon={easy ? <SquareCheck /> : <Square />} onClick={() => setEasy(!easy)}`; the "Your picks" link stays for players.
- [ ] **Step 2: Signed out.** From `sm` up, `EasyModeToggle` sits left of "Sign in" in the header and reads "Bigger text" with a text-size icon; pressed = `ink` fill, white text and a check. Below `sm` it moves to the bottom of the menu sheet as a full-width toggle reading "Bigger text and buttons" (the phone header has no room; the menu is labelled "Menu"). One component, two placements.
- [ ] **Step 3: `/welcome` offer.** After a successful claim or "I'm new", `ChoosePlayer` shows `EasyModeOffer` in place of the form instead of navigating (`current` = the cookie, read with `parseEasyCookie` on the server and passed down). Title: `Which size is easier to read?` Two large choice buttons side by side from 375px (stacked below), each a live preview drawn at its own size: `This size` (16px text, a 44px sample button reading "Save my picks") and `Bigger text and buttons` (20px text, a 56px sample button). The current one carries a check and `Chosen`. Under them: `You can change this any time in your account menu.` Tapping a choice: if it differs from `current`, write the cookie and `saveEasyMode` (the account is a player now); then `window.location.replace(next)`. A failed save shows `ErrorState` with the message and keeps both choices; a `Continue without changing` link goes to `next`. The offer appears only on this step, so once per account.
- [ ] **Step 4: Verify** at 320, 375 and 1280px: signed out (toggle in header ≥ sm, in the sheet below), unlinked (menu item; cookie only), player (menu item; SQL shows the column flip; sign out → same size; sign in on a fresh context → same size). New account → `/welcome` → choose "Mock No Picks" (or any free player) → offer → `Bigger text and buttons` → lands on the return page big; SQL `easy_mode = true`. Signed out with the toggle on → sign up → choose a player → the offer shows `Bigger text and buttons` as `Chosen` and SQL already has `true` (copied at claim).
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: bigger text and buttons switch and welcome offer"`

---

### Task 7: Easy layout rules and the always-on audit

**REQUIRED:** invoke `frontend-design` before writing UI code, then `web-design-guidelines` in Step 5.

**Files:**
- Create: `components/states/more-details.tsx`
- Modify: every grid with two or more columns; `components/game-card/team-row.tsx` (UI plan); `components/navigation.tsx`; pages with charts or extra stats (`/`, `/leaderboard`, `/leaderboard/[userId]`); `components/ui/button.tsx` (remove `icon` size); `tests/design-tokens.test.ts`; `docs/design.md`

**Interfaces:**
- Produces: `MoreDetails({ label?: string; children })` — normal mode: renders `children`; easy mode: an outline `Button` reading `More` (then `Less`) with `aria-expanded`/`aria-controls`, children hidden until opened.

- [ ] **Step 1: Failing test** in `tests/design-tokens.test.ts`:

```ts
test("every multi-column grid goes to one column in easy mode", () => {
  for (const f of globSync("{app,components}/**/*.tsx"))
    for (const lit of readFileSync(f, "utf8").match(/(["'`])(?:(?!\1).)*\bgrid-cols-[2-9]\b(?:(?!\1).)*\1/g) ?? [])
      assert.match(lit, /\beasy:grid-cols-1\b/, `${f}: ${lit}`);
});
test("no icon-only button size", () => {
  assert.doesNotMatch(readFileSync("components/ui/button.tsx", "utf8"), /\bicon:/);
});
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.**
  - `easy:grid-cols-1` on every such grid (the two-column picks list included); lists of neighboring tap targets use `gap-tap`.
  - `MoreDetails` around the home page's trend section, the player page's season history and max-points line, and the leaderboard row's secondary numbers. On `/trends` the chart is the page's subject and stays open. Every wrapper the 4/7 plan marked `data-secondary` (split bars, "max swing", the analysis page's "Every game") becomes a `MoreDetails`; `git grep -n "data-secondary"` → nothing afterwards.
  - Team rows in easy mode (Review Focus 5): `easy:` classes override the fill (`easy:bg-background! easy:text-foreground!`), a 6px left edge in the team color stays, and the picked row shows a check and the words `Your pick`.
  - Always-on rules, for everyone: remove the `icon` button size; every button shows a word (the menu trigger reads `Menu`; the desktop rail shows each label under its icon instead of a hover tooltip; the year selector keeps its visible value); nothing is reachable only by hover or swipe (arrows the UI plan shows on hover stay visible; any swipe has buttons); every write ends in a toast starting `Saved` (or Phase 6's status bar); every error text names what to do next (sweep `errorMessage` callers and route `error` strings).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Audit both modes.** Run `web-design-guidelines` on the files changed in Tasks 3–7 and fix what it reports (note any skipped item and why in the commit body). Then for every route, normal and easy, at 320, 375, 1280px and at 1280px with 200% browser zoom (a 640px-wide viewport is the stand-in): screenshot; `document.documentElement.scrollWidth <= innerWidth`; in easy mode no `a, button, [role=combobox], [role=radio], input` box under 56px tall and no computed `font-size` under 18px on any text node; open a select, a dialog and the account menu in easy mode (they scale too).
- [ ] **Step 6: Spec check.** With easy mode on, at 375px, as someone new: sign up → choose a player → the offer → (Phase 6's picks page once it exists; until then the player's page) → standings. Each screen has one obvious next step in words; nothing needs explaining. Record it as a screenshot sequence in `.baseline/easy-walkthrough/`.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat: easy layout rules and always-on basics everywhere"`

---

## Cross-phase notes

- **Every later phase (3, 5, 6, 7, 8 UI) builds only with the tokens and components here:** colors `ink chalk pen goldenrod turf miss drained` and the shadcn names; `font-display`; type steps `text-xs…text-4xl` (`text-xs` never for a sentence); `rounded-control/card/pill`; `shadow-overlay` only on floating layers; `tap-target`, `gap-tap`; `easy:` variant; `Card`, `Button` (`default | outline | ghost | destructive | link`, sizes `default | compact`), `Badge`, `EmptyState`, `ErrorState`, `SignInPrompt`, `MoreDetails`; for picks, Phase 5's `<LockCountdown>`/`<PicksHidden>` and Phase 6's status bar. `tests/design-tokens.test.ts` fails on a raw color, palette class, arbitrary size, stray shadow, or a multi-column grid without `easy:grid-cols-1`. A needed new value goes into `globals.css` and `lib/design-tokens.ts` with a contrast pair.
- **Always-on (9.2) for every phase:** words on every button, no hover/gesture-only action, "Saved" after every change, errors that say what to do next, AA contrast, 200% zoom, and the pick deadline as Phase 5's `<LockCountdown>`.
- **Phase 3 (live strip):** its `Show all` grid carries `easy:grid-cols-1` (the grid test enforces it). **Phase 5 (bracket):** its "`< lg` or `data-easy`" round view reads the attribute this plan sets. **Phase 6 (pick form):** one column in easy mode comes from the `easy:` variant, not a second layout; the account-menu item sits beside its `Your picks` link in `header-user-button.tsx`.
- **9.3 (in the Phase 6 plan):** `ChoosePlayer`'s success goes to `/continue?to=…`. `EasyModeOffer` takes that destination as `next` (whatever `ChoosePlayer` would have navigated to: `returnTo` before Phase 6, `/continue?to=…` after), so the offer always comes first and 9.3's redirect still happens. Whichever plan lands second keeps this order; Phase 6's "choose a no-picks player → `/picks`" checks then pass through the offer.
- **4/7 plan (analytics):** its `data-secondary` wrappers become `MoreDetails` in Task 7; chart colors are the `--chart-*` tokens.
- **Phase 8 (email):** emails are outside the app's CSS; use `lib/design-tokens.ts` colors.
- **Mock season plan:** `writeMockSeason` never sets `easy_mode`.
- **Shared files:** `app/layout.tsx` (this plan, the UI plan, the mock plan's Test season), `app/(dashboard)/layout.tsx` and `components/navigation.tsx` (UI plan, Phases 3/5/6 nav items), `components/auth/header-user-button.tsx` and `components/auth/choose-player.tsx`/`app/welcome/page.tsx` (9.3), `app/globals.css` and `components/ui/*` (every UI phase), `db/schema/users.ts`, `db/utils/pool-users.ts` and `lib/access.ts` (Phase 2 merge tool, Phase 1 claim), `tests/route-access.test.ts` (Phases 5, 6, 7 routes).

## Open questions for the owner

1. **Easy mode is set on `<html>` by the root layout rather than the dashboard layout** (only the root renders `<html>`, and `/welcome` and sign-in should follow the setting too). Recommended and assumed: yes.
2. **A cookie left on from signed-out browsing does not override an account that has the setting off** (copied only when the account first gets a player). Recommended and assumed: the account wins, so the setting follows the person across devices.
3. **Signed-out visitors on phones find the switch at the bottom of the menu, not in the header** (the 320px header has no room). Recommended and assumed: yes; from tablet width up it sits in the header.
4. **The account button stays a picture (Clerk's avatar) without a word on phones.** Recommended and assumed: yes, it is the person's own picture, not an action icon; its menu items are words. Alternative: Clerk's `showName` next to it from `sm` up.
5. **Muted text darkens from `#64748B` to `#475569` for everyone** (the old value is 4.4:1 on the page background and fails AA). Recommended and assumed: yes.
6. **Easy mode shows team rows as white with a team-color edge instead of a full team-color fill** (most team colors cannot reach the AAA contrast the setting promises). Recommended and assumed: yes.
