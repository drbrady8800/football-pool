# Independent UI (4.1–4.4, 7.4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the app easy and fun on a phone: a menu that closes itself, two-column picks with what is still at stake on top, and a points trend that is correct and readable at any range.

**Architecture:** The order of picks, the trend timeline and the trend range are pure functions (`lib/pick-state.ts`, `lib/scoring.ts`, `lib/trend-range.ts`). One responsive game card replaces the old layouts and sizes itself by container query, so the same component works in half a phone and in a 900px header. `/api/standings/all` becomes load → compute → label.

**Tech Stack:** Next.js 16.4, React 19.3, TypeScript 7, Tailwind 4 (container queries are built in), Radix through shadcn, TanStack Query 5, Recharts 3, `next/font`, `node:test` through `tsx`.

**Spec:** `docs/v2-plan.md` sections 4.1–4.4 and 7.4, plus the owner's decisions below. Builds on `docs/superpowers/plans/2026-11-29-phase-0-foundations.md` and Phases 1–2 as listed in Global Constraints.

## Global Constraints

- **Invoke the `frontend-design` skill (Skill tool) before writing UI code** in Tasks 1, 3, 5 and 6 (owner requirement). The visual decisions are already made in "Design" below: use the skill to execute and critique them from screenshots, not to choose another direction.
- "UI must feel seamless, easy to understand, and exciting, mobile-first."
- Two columns on phones too: "compact card variant (logo + abbr + score, stacked)".
- Order: "upcoming bowls + CFP picks with teams still alive first, pending-but-dead next, finished games last, then by date", using `getEliminatedTeamIds` from `lib/scoring.ts`.
- Out of scope: 4.5, 4.6, 5.x, 3.3. Task 3 leaves the seam for 4.5.
- Unit tests only for the ordering, timeline and range rules. Everything else is verified with the playwright-cli skill at 375px and 1280px; Tasks 1, 3, 5 and 6 also at 320px. No horizontal page scroll at any of them.
- Below `sm`, nav links, buttons, selects, range options and team rows are at least 44px tall; player-name pills at least 40px. Color is never the only signal: every state also has an icon and a word.
- shadcn rules: semantic tokens except for team colors, `gap-*` not `space-*`, `size-*`, `cn()`, a title in every `Sheet`. Navigation is a link, never `onClick` + `router.push`. Derived state, no effects.
- Copy: sentence case, plain verbs, no middle dots, no `→` after link text.
- 2 spaces, no trailing commas; do not run `npm run prettier`. Every task ends with `npm test && npm run typecheck && npm run build` passing.
- **Runs after Phases 0, 1 and 2, in that order; where this plan names Phase 0 scoring helpers, Phase 2's replace them:** `isCfpGame(game.name)` → `game.cfpSlot !== null`; `getGamePointValue(game.name)` → `game.pointValue`; `PickGame` picks `cfpSlot` instead of `name`; every `ScoringGame` fixture gets `cfpSlot: null, pointValue: 1` by default, and CFP fixtures a slot and its value. The stake chip is Phase 2's `<PointsMarker value />`, moved into the new card rather than rebuilt. If Phase 2 has not landed, stop: do not reintroduce name-based rules.
- **Runs after Part A of `2026-12-02-phase-9-design-and-easy-mode.md` (9.1 tokens) merges** (spec: "9.1 tokens before or with the UI plan"). Use only its tokens, classes and components (`docs/design.md`); `tests/design-tokens.test.ts` fails on any raw hex, palette class, arbitrary size or stray shadow in `app/` or `components/`. A value this plan needs that is missing (e.g. chart colors) is added to `app/globals.css` and `lib/design-tokens.ts`, never inline.
- Keep whatever Phase 1 put in the header's right group (user button), and any guard it put on an API route. Add an Admin link to the nav, shown only to admins (Phase 1's `useViewer`-style admin flag; if Phase 1 exposes none to the client, leave it out and note it).
- **Use `?year=2025` (or 2024) for every browser check.** `getBowlYear()` is already 2026 and has no data.
- **9.2 always on, for everyone** (spec): WCAG AA contrast; plain words on every button and label; no hover-only or gesture-only actions; "Saved" after every change; plain-language errors that say what to do next; the pick deadline as a countdown (Phase 5's `<LockCountdown>`); works at 200% browser zoom.
- **Own worktree and database:** `.worktrees/v2-independent-ui` (branch `v2-independent-ui`), database `fp_independent_ui` in the shared `football-pool-postgres` container, copied read-only from `verceldb` as the 9.1 plan's Task 1 Step 1 does, `.env.local` pointed at it with `sed -i ''` (never printed), `npm run db:migrate && npm run db:seed-mock`. `pg_dump` into `.baseline/` before any step that writes to it; never `verceldb`, never production.

## Design

Subject: a family's bowl pool. Its material is team colors and the scorebug in the corner of a broadcast. **The one bold move: a pick wears its team's color while it can still score, and loses the color when it can't.** A player's page reads at a glance, with a block of color on top and gray below. Everything else stays quiet. Critique applied: the default here would be pastel green/red cards with tinted gradients (today's design); those say "right or wrong" but not "whose team", so they go.

| Token | Value | Use |
|---|---|---|
| ink | `#020817` (existing foreground) | text, active nav, selected range |
| chalk | `#F1F5F9` | page, drained rows' surroundings |
| goldenrod | `#F4C542` | stake chip and active-nav edge only (ink text 12.3:1) |
| turf | `#15803D` | check icon, won (5.0:1 on white) |
| miss | `#B91C1C` | X icon, lost (6.5:1) |
| drained | `#E2E8F0` with `#334155` text | a pick that can't score (8.4:1) |

Type: Sofia Sans Extra Condensed 700/800 (`font-display`, `next/font/google`) for abbreviations, scores, page titles and nav labels, because condensed capitals and numerals fit a 127px card at 20px; system sans for everything else. Left-aligned throughout. Motion: none on load; `motion-safe:active:scale-[0.98]` on tappable cards.

Card, about 127px wide at 320 and 154px at 375 (12px page + 16px card padding, 8px gap):

```
CFP Semifinal      3 pts     name, 1 line, then the goldenrod stake chip
[(logo) MIA          24]     picked: row filled with the team color, 44px tall
 (logo) OSU          14      other: white, with a 4px team-color left edge
 v Won 3 pts                 status: icon and words, text-xs
```

Nav: the sheet stays, and there is **no bottom tab bar**: Phases 5–7 take the nav to 6–8 destinations, past a tab bar's five, and a fixed bar would take height from the two-column list and the 3.3 scoreboard strip.

Range control: one joined segmented control ("All", "CFP only", "Last 7 days"; selected = ink fill and bold), then "From" and "To" selects. No Recharts `Brush`: its handles are too small for a thumb and fight page scrolling.

## Review Focus

1. Pick whose team is not in the game that was played (80 finished picks and 38 pending ones in the local DB): the card must still say who was picked. → Task 3
2. Game marked complete with no winner (2025 Duke's Mayo Bowl, 29–43; 32 picks): not shown as lost, no crash, sorts as finished. → Task 2
3. Link followed while viewing 2025: stays in 2025 rather than jumping to the empty current season. → Task 1
4. Season with no games, picks or standings (2026 today): a sentence saying what happens next, not a permanent skeleton, "undefined's Picks", or an empty card. → Task 6
5. Logo that fails to load (all 134 URLs are `http://`, and TBD slots have none): the abbreviation in a circle, same size, no layout shift. → Task 3

## File Structure

| File | Responsibility |
|---|---|
| `lib/pick-state.ts` (new) | `getPickState`, `groupPicks` |
| `lib/scoring.ts` | + `computeTimeline` |
| `lib/trend-range.ts` (new) | `sliceTimeline`, `TrendRange` |
| `lib/team-color.ts` (new) | `readableInk` |
| `components/season-link.tsx` (new) | `next/link` that keeps the viewed season |
| `components/page-title.tsx` (new) | current page's name in the phone header |
| `components/game-card/game-card.tsx` (new) | The responsive card; replaces `base-game-card.tsx` |
| `components/game-card/{team-row,team-logo}.tsx` (new) | One team line; logo with fallback |
| `components/trend-range-control.tsx` (new) | Presets + From/To |
| `components/ui/toggle-group.tsx` (new, shadcn) | Segmented control |
| `components/states/empty-state.tsx` (from 9.1 Part A) | One sentence and an optional link |

---

### Task 1: Navigation, header and season links (4.1, part of 4.2)

**Files:**
- Create: `components/season-link.tsx`, `components/page-title.tsx`
- Modify: `components/navigation.tsx`, `app/(dashboard)/layout.tsx`, `app/layout.tsx`, `app/globals.css`, `components/dashboard-breadcrumbs.tsx`, `components/leaderboard.tsx`, `components/card-header-link.tsx`, `app/(dashboard)/games/[gameId]/page.tsx`, `app/(dashboard)/page.tsx`

**Interfaces:**
- Produces: `SeasonLink(props: React.ComponentProps<typeof Link>)` (default export); `navItems`, `isActiveRoute(pathname: string, href: string): boolean` from `components/navigation.tsx`; CSS utilities `font-display`, `bg-goldenrod`, `bg-turf`/`text-turf`, `bg-miss`/`text-miss`, `bg-drained`/`text-drained-foreground`.

- [ ] **Step 1: Branch.** `git switch -c v2-independent-ui` from the branch holding Phases 0–2.
- [ ] **Step 2: Tokens.** Already in place from 9.1 Part A: `font-display` (Sofia on `<html>`), `ink`, `chalk`, `goldenrod`, `turf`, `miss`, `drained`, `drained-foreground` with the Design table's values. Check they exist; add nothing.
- [ ] **Step 3: `SeasonLink`.** A `Link` whose string `href` goes through Phase 2 Task 11's `useYearHref()` (always the viewed year) unless it already has `year=`. Use it for every internal link in the files above; `CardHeaderWithLink` becomes one real link, with its arrow always visible (hover does not exist on touch); home "View Picks" becomes `<Button asChild><SeasonLink …>`.
- [ ] **Step 4: `isActiveRoute`.** `/` matches only `/`; any other href matches itself and paths under `href + "/"`, so `/leaderboard/<id>` lights Leaderboard. The matching link gets `aria-current="page"`, ink fill, white text and, in the sheet, a 4px goldenrod left edge. Both `<nav>`s get `aria-label="Main"`. Leave Predictions commented out.
- [ ] **Step 5: Sheet.** Controlled, with no effect: state is `openAt: string | null`; `open = openAt === pathname`; `onOpenChange = (o) => setOpenAt(o ? pathname : null)`. Links are `<SheetClose asChild><SeasonLink>`. The state covers browser Back with the menu open; `SheetClose` covers tapping the page you are on. Rows are 48px, `font-display text-xl`; `<SheetHeader><SheetTitle>Big George's Football Pool</SheetTitle></SheetHeader>` (the header reserves room for the Close text); trigger is a `compact` button showing the icon and the word `Menu` (9.2: never an icon alone).
- [ ] **Step 6: Layout.** Outer `<main>` → `<div>` (today there are two nested). Header is one flex row: left group (`min-w-0 flex items-center gap-2`) = `MobileNav`, `PageTitle` (`font-display text-xl truncate md:hidden`, the active nav item's label, else the first path segment capitalized), `DashboardBreadcrumbs` (unchanged, with long names truncated); right group = `YearSelector` and whatever Phase 1 added. Content `<main>`: `grid-cols-[minmax(0,1fr)]`, `p-3 sm:px-6`, so wide children cannot stretch the page. Add `html { scroll-padding-top: 3.5rem }`.
- [ ] **Step 7: Verify in the browser.** At 320 and 375px: header on one line; open menu → tap Games → closed, Games lit, focus back on the trigger; tap the current page → closed; open menu → browser Back → closed; Escape closes. `/games?year=2025` → game → player → Leaderboard: URL keeps `year=2025` throughout. At 1280px: rail lit on `/leaderboard/<id>`; Cmd-click opens a new tab. No Radix title warning in the console.
- [ ] **Step 8: Commit** — `git add -A && git commit -m "feat: self-closing mobile menu, active routes, season-keeping links"`

---

### Task 2: Pick state and order (4.4)

**Files:**
- Create: `lib/pick-state.ts`
- Test: `tests/pick-state.test.ts`

**Interfaces:**
- Consumes: `ScoringGame`, `isCfpGame` from `@/lib/scoring`.
- Produces:

```ts
type PickState = "alive" | "dead" | "correct" | "incorrect" | "undecided";
type PickGame = Pick<ScoringGame, "id" | "name" | "gameDate" | "isComplete" | "winningTeamId">;
type Sortable = { game: PickGame; winningTeamId: string };
getPickState(game: PickGame, pickedTeamId: string, eliminatedTeamIds: string[]): PickState
groupPicks<T extends Sortable>(picks: T[], eliminatedTeamIds: string[]): { alive: T[]; dead: T[]; finished: T[] }
```

- [ ] **Step 1: Write the failing tests** in `tests/pick-state.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { getPickState, groupPicks } from "@/lib/pick-state";

const CFP = "College Football Playoff Semifinal at the Vrbo Fiesta Bowl";
const game = (id: string, day: number, o: object = {}) => ({
  id, name: "Rate Bowl", gameDate: `2025-12-${String(day).padStart(2, "0")}T18:00:00Z`,
  isComplete: false, winningTeamId: null as string | null, ...o
});
const done = (w: string | null) => ({ isComplete: true, winningTeamId: w });

test("pending: alive, unless the picked team lost a CFP game and this is a CFP game", () => {
  assert.equal(getPickState(game("1", 20), "x", ["x"]), "alive");
  assert.equal(getPickState(game("1", 20, { name: CFP }), "x", []), "alive");
  assert.equal(getPickState(game("1", 20, { name: CFP }), "x", ["x"]), "dead");
  assert.equal(getPickState(game("1", 20, { name: null }), "x", ["x"]), "alive");
});
test("finished: winner decides, and no winner yet is neither right nor wrong", () => {
  assert.equal(getPickState(game("1", 20, done("x")), "x", ["x"]), "correct");
  assert.equal(getPickState(game("1", 20, done("y")), "x", []), "incorrect");
  assert.equal(getPickState(game("1", 20, done(null)), "x", []), "undecided");
});
test("alive first, dead next, finished last; each by date, then id; input untouched", () => {
  const p = (g: ReturnType<typeof game>, winningTeamId = "x") => ({ game: g, winningTeamId });
  const picks = Object.freeze([
    p(game("f2", 21, done("y"))), p(game("f1", 20, done("x"))), p(game("f3", 22, done(null))),
    p(game("d1", 10, { name: CFP }), "out"), p(game("a3", 30)),
    p(game("b", 25)), p(game("a", 25))
  ]);
  const g = groupPicks([...picks], ["out"]);
  const ids = (xs: { game: { id: string } }[]) => xs.map((x) => x.game.id);
  assert.deepEqual([ids(g.alive), ids(g.dead), ids(g.finished)], [["a", "b", "a3"], ["d1"], ["f1", "f2", "f3"]]);
  assert.equal(picks[0].game.id, "f2");
});
test("a Date and an ISO string compare as the same instant", () => {
  const later = { game: { ...game("a", 1), gameDate: new Date("2025-12-31T00:30:00Z") }, winningTeamId: "x" };
  const sooner = { game: game("b", 30), winningTeamId: "x" };
  assert.deepEqual(groupPicks([later, sooner], []).alive.map((x) => x.game.id), ["b", "a"]);
});
```

- [ ] **Step 2: Run.** `npm test` → FAIL, cannot find `@/lib/pick-state`.
- [ ] **Step 3: Implement.** `"dead"` requires `isCfpGame(game.name)` and an eliminated pick. Finished = `correct`, `incorrect`, `undecided` together. Compare with `new Date(x).getTime()`, then `id.localeCompare`; `toSorted`, never in-place.
- [ ] **Step 4: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: pure pick state and ordering"`

---

### Task 3: One game card, two columns everywhere (4.3, 4.4)

**Files:**
- Create: `components/game-card/{game-card,team-row,team-logo}.tsx`, `lib/team-color.ts`
- Delete: `components/game-card/base-game-card.tsx`
- Modify: `components/ui/card.tsx`, `components/game-card/{index.ts,player-game-card,pickable-game-card,info-game-card,game-card-skeleton}.tsx`, `components/games-list.tsx`, `components/score-prediction-form.tsx`, `app/(dashboard)/leaderboard/[userId]/page.tsx`

**Interfaces:**
- Consumes: Task 1 tokens and `SeasonLink`; `getPickState`, `groupPicks`, `PickState`; `getDisplayGame` (Phase 0); `getGamePointValue`.
- Produces: `PlayerGameCard`, `PickableGameCard`, `InfoGameCard`, `GameCardSkeleton` keep their names and props, except that `PlayerGameCard` gains `pointsEarned: number | null`. `genericTeam` stays exported; `BaseGameCard` and `GameStatus` go. Card root carries `data-pick-state={PickState | undefined}`.

```ts
type GameCardProps = {
  game: GameWithTeams; href?: string;
  pick?: { winner: Team; state: PickState; pointsEarned: number | null };
  selection?: { teamId?: string; onSelect: (teamId: string) => void };
};
readableInk(hex: string): "#020817" | "#FFFFFF"   // higher WCAG contrast (9.1's contrastRatio, lib/contrast.ts); malformed hex → "#020817"
```

- [ ] **Step 1: `TeamLogo`.** `<img>` with `http://` rewritten to `https://` (ESPN serves both), `width`/`height` attributes, `loading="lazy"`, `alt=""` (the name is always beside it), in a white circle so a logo never sits on its own color. No URL or `onError` → the abbreviation in a drained circle.
- [ ] **Step 2: `TeamRow`.** 44px; logo, label, score (`font-display text-xl`, right-aligned, `tabular-nums`). Label: `abbreviation.trim() || name`, with the full name `sr-only`; from a 288px container (`@2xs:`) the full name, truncated (longest is "Florida International"). Filled row: background `primaryColor`, text `readableInk(primaryColor)` (all 77 teams in the two seasons reach at least 4.6:1, and this text is large). Lighter weight for the losing row once finished; no strikethrough.
- [ ] **Step 3: `GameCard`.** Root is `@container`, `h-full`, a `SeasonLink` when `href`, with a visible `focus-visible` ring. Name line: CFP names become "CFP First Round", "CFP Quarterfinal", "CFP Semifinal" or "CFP Championship"; others as is, `line-clamp-1` with the full name in `title`. Stake chip: `{getGamePointValue(name)} pts` ("1 pt" for one), goldenrod only when `state` is `alive` or there is no pick and the game is pending; otherwise plain text. Which row is filled:

| Mode | Filled row | Status line |
|---|---|---|
| player, alive | pick, team color | `Fri Jan 9, 7:30 PM` |
| player, dead | pick, drained; logo `grayscale` | X `Out` |
| player, correct | pick, team color | check `Won 3 pts` (`pointsEarned`) |
| player, incorrect | pick, drained | X `Lost` |
| player, undecided | pick, drained | clock `Final, winner not posted` |
| info, pending | none | date and time |
| info, finished | winner, team color | `Final` |
| selectable | selected, team color | date; rows are `<button aria-pressed>`, with a check when selected |

  If the picked team is neither displayed team, no row is filled and a line `Picked UGA` with the logo goes above the status line. A filled pick row starts with `sr-only` "Pick: ". A TBD row in selectable mode is `disabled`, so `'N/A'` can never be picked. Show scores only if both are non-null. Dates use `date-fns` `EEE MMM d, h:mm a` in the viewer's zone.
- [ ] **Step 4: Seam for 4.5.** `dead` here is only drained color, grayscale logo and "Out". 4.5 will (a) widen `getPickState`'s dead rule, which re-sorts and re-styles by itself, and (b) add strikethrough and the lost-points note under `[data-pick-state="dead"]`. Keep dead styling in one `data-[pick-state=dead]` block and use no strikethrough or opacity elsewhere.
- [ ] **Step 5: Lists.** `CardHeader`/`CardContent` in `components/ui/card.tsx` become `p-4 sm:p-6` (a phone column needs the room). `games-list.tsx`: `grid grid-cols-2 gap-2 sm:gap-4` always, skeletons too, `predictionMode` included; `ScorePredictionForm` moves out of the card's cell to `col-span-2` and reads `homeTeam?.name ?? "Home team"` (the TBD 2025 final crashes it today). Skeleton: two 44px rows, no fixed widths.
- [ ] **Step 6: Player page.** `groupPicks` with `useEliminatedTeams` and, per group with any picks, an `h2` (`col-span-2`): `Still alive (3)`, `Out (2)`, `Finished (28)`. Header: name in `font-display`, `standing.points` large, and, when any pick is alive, `Up to {maxPoints - points} more`. Name falls back to `picks[0]?.user.name`, so it is never "undefined's Picks". Remove the duplicated mobile/desktop badge rows and outer `px-4`.
- [ ] **Step 7: Verify in the browser** with screenshots at 320, 375 and 1280px:
  - `/leaderboard/<id>?year=2025`: two columns; order alive → out → finished; a dead semifinal pick is drained with "Out"; the Duke's Mayo card reads "Final, winner not posted" and is in Finished; a pick not in the game's matchup shows "Picked …".
  - Same player in 2024: every section is Finished; no "Up to" line.
  - `/games?year=2025`, home, `/games/<id>` header (full names, since it is wide), `/predictions?year=2025` (select and deselect a team; TBD rows are inert; the score form does not crash).
  - Block `a.espncdn.com` → abbreviation circles and unchanged layout. In grayscale every state can still be told apart.
  - Keyboard: Tab reaches each card once, Enter opens it. Accessibility snapshot of a card reads both team names, the score, "Pick:" and the status.
- [ ] **Step 8: Critique against Design** (frontend-design's self-critique, from the screenshots): color only where a pick can score; remove one thing.
- [ ] **Step 9: Commit** — `git add -A && git commit -m "feat: scorebug game card, two-column picks, alive picks first"`

---

### Task 4: Correct trend timeline (7.4, from Phase 0)

Today rows are grouped by game *name* while sorted by date then user, so games sharing a kickoff interleave into many broken rows (2025-12/01: Duke's Mayo and Holiday both at 2026-01-03 01:00 UTC), and a player with no pick on a game has a hole in their line.

**Files:**
- Modify: `lib/scoring.ts`, `lib/types.ts`, `app/api/standings/all/route.ts`, `lib/api/standings.ts`
- Test: `tests/timeline.test.ts`

**Interfaces:**
- Consumes: `SeasonScoringData`, `computeStandings`, `getChampionshipTotal`, `getTiebreakResults`, `loadSeasonScoringData`.
- Produces:

```ts
type TimelineRow = { gameId: string; gameDate: string; isCfp: boolean; points: Record<string, number> };  // gameDate ISO
const TIEBREAK_ROW_ID = "tiebreak";
computeTimeline(data: SeasonScoringData): TimelineRow[]        // lib/scoring.ts
type StandingChartRow = TimelineRow & { game: string };        // lib/types.ts, replaces StandingChartColumn
// GET /api/standings/all → StandingChartRow[]
```

- [ ] **Step 1: Write the failing tests** in `tests/timeline.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import * as s from "@/lib/scoring";

const CHAMP = "College Football Playoff National Championship";
const game = (id: string, day: string, o: Partial<s.ScoringGame> = {}): s.ScoringGame => ({
  id, name: "Some Bowl", gameDate: `2026-01-${day}T01:00:00Z`, isComplete: true,
  homeTeamId: `h${id}`, awayTeamId: `a${id}`, winningTeamId: `h${id}`, homeTeamScore: 20, awayTeamScore: 10, ...o
});
const pick = (userId: string, gameId: string, pointsEarned: number | null = 1) =>
  ({ userId, gameId, winningTeamId: `h${gameId}`, pointsEarned });
const users = ["u1", "u2", "none"].map((id) => ({ id, name: id }));
const run = (o: Partial<s.SeasonScoringData>) =>
  s.computeTimeline({ users, games: [], picks: [], scorePredictions: [], ...o });
const pts = (rows: s.TimelineRow[]) => rows.map((r) => [r.gameId, r.points]);

test("games sharing a kickoff make one row each, whatever order picks arrive in", () => {
  const games = [game("y", "03"), game("x", "03"), game("w", "02")];
  const picks = [pick("u1", "y"), pick("u2", "x"), pick("u2", "w"), pick("u1", "x"), pick("u2", "y"), pick("u1", "w")];
  assert.deepEqual(pts(run({ games, picks })), [["w", { u1: 1, u2: 1 }], ["x", { u1: 2, u2: 2 }], ["y", { u1: 3, u2: 3 }]]);
});
test("no pick on a game carries the total forward; late starters begin at 0, not a hole", () => {
  const rows = run({ games: [game("1", "01"), game("2", "02")], picks: [pick("u1", "1"), pick("u2", "2")] });
  assert.deepEqual(pts(rows), [["1", { u1: 1, u2: 0 }], ["2", { u1: 1, u2: 1 }]]);
});
test("players with no pick on a finished game, pending games, other seasons and unpicked games are left out", () => {
  const rows = run({
    games: [game("1", "01"), game("p", "02", { isComplete: false, winningTeamId: null }), game("z", "01")],
    picks: [pick("u1", "1"), pick("u1", "p", null), pick("none", "p", null), pick("u2", "old")]
  });
  assert.deepEqual(pts(rows), [["1", { u1: 1 }]]);
  assert.deepEqual(run({}), []);
});
test("finished game without a winner is a flat row", () => {
  const rows = run({ games: [game("1", "01"), game("2", "02", { winningTeamId: null })], picks: [pick("u1", "1"), pick("u1", "2", null)] });
  assert.deepEqual(pts(rows), [["1", { u1: 1 }], ["2", { u1: 1 }]]);
});
test("tie breaker row: last, adds points, skips non-players, and ends at the leaderboard's totals", () => {
  const data = {
    users, games: [game("c", "20", { name: CHAMP }), game("1", "02")],
    picks: [pick("u1", "1"), pick("u1", "c", 4), pick("u2", "c", 0)],
    scorePredictions: [{ userId: "u1", score: 30 }, { userId: "none", score: 30 }]
  };
  const rows = s.computeTimeline(data);
  assert.deepEqual(rows.map((r) => [r.gameId, r.isCfp]), [["1", false], ["c", true], [s.TIEBREAK_ROW_ID, true]]);
  assert.deepEqual(rows[2].points, { u1: 9, u2: 0 });
  assert.equal(rows[2].gameDate, "2026-01-20T01:00:00.000Z");
  for (const st of s.computeStandings(data)) assert.equal(rows[2].points[st.userId], st.points);
});
test("no tie breaker row until the championship is complete, or when nobody guessed", () => {
  const games = [game("c", "20", { name: CHAMP, isComplete: false, winningTeamId: null }), game("1", "02")];
  assert.equal(run({ games, picks: [pick("u1", "1")], scorePredictions: [{ userId: "u1", score: 30 }] }).length, 1);
  assert.equal(run({ games: [game("c", "20", { name: CHAMP })], picks: [pick("u1", "c", 4)] }).length, 1);
});
```

- [ ] **Step 2: Run.** `npm test` → FAIL, `computeTimeline` is not a function.
- [ ] **Step 3: Implement `computeTimeline`.** Completed games with ≥ 1 pick, ordered by date, then id; row per game; points `Number(pointsEarned) || 0`. Players = users with ≥ 1 pick on a completed game in `data.games`, present on every row. Tie breaker when `getTiebreakResults` has a result for a player, dated as the championship. Each row gets its own `points` object.
- [ ] **Step 4: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 5: Thin the route.** `computeTimeline(await loadSeasonScoringData(season))` plus one query for `gameId → "ABBR vs ABBR"` (teams left-joined; a missing side reads `TBD`); `game` is `"Tie Breaker"` for that row. Delete the cumulative SQL. Keep the 400 and 500 messages verbatim, and any guard Phase 1 added. Replace `StandingChartColumn` everywhere.
- [ ] **Step 6: Verify against the local DB** (dev server; sign in or pass the session if Phase 1 protects this route):

```bash
B=http://localhost:3000/api; for y in 2024 2025; do
curl -s "$B/standings/all?year=$y" > /tmp/t.json; jq -r 'length, ([.[].points|length]|unique|@csv)' /tmp/t.json
curl -s "$B/standings?year=$y" | jq -S '[.standings[]|{key:.userId,value:.points}]|from_entries' > /tmp/s.json
jq -S '.[-1].points' /tmp/t.json | diff - /tmp/s.json && echo same; done
```

  Expected: 2024 → `33`, `34`, `same`; 2025 → `30`, `32`, `same`. Old code gives more than 30 rows for 2025.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "fix: compute the points trend per game, with no gaps"`

Between this task and Task 5 the chart does not compile against the old shape: in this task change `points-trend.tsx` only enough to typecheck (`row.points[userId]`); Task 5 replaces it.

---

### Task 5: Trend range and a readable chart (7.4)

**Files:**
- Create: `lib/trend-range.ts`, `components/trend-range-control.tsx`, `components/ui/toggle-group.tsx` (and `toggle.tsx`, via the CLI)
- Modify: `components/points-trend.tsx`, `app/(dashboard)/trends/page.tsx`, `components/multi-select.tsx`, `app/globals.css`
- Test: `tests/trend-range.test.ts`

**Interfaces:**
- Consumes: `StandingChartRow`.
- Produces:

```ts
type RangeRow = { gameId: string; gameDate: string; isCfp: boolean };
type TrendRange = { preset: "all" | "cfp" | "last7" } | { preset: "custom"; fromGameId: string; toGameId: string };
sliceTimeline<T extends RangeRow>(rows: T[], range: TrendRange): T[]
MultiSelect prop: max?: number      // at max, unchecked options are disabled and "Select All" is hidden
PointsTrend props: miniature?: boolean; highlights?: (string | null)[]; range?: TrendRange
```

- [ ] **Step 1: Write the failing tests** in `tests/trend-range.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { sliceTimeline } from "@/lib/trend-range";

const row = (gameId: string, gameDate: string, isCfp = false) => ({ gameId, gameDate, isCfp });
const rows = [
  row("a", "2025-12-20T01:00:00.000Z", true), row("b", "2025-12-27T00:59:59.999Z"),
  row("c", "2025-12-27T01:00:00.000Z"), row("d", "2026-01-01T17:00:00.000Z", true),
  row("e", "2026-01-03T01:00:00.000Z"), row("f", "2026-01-03T01:00:00.000Z")
];
const ids = (r: typeof rows) => r.map((x) => x.gameId).join("");
const cut = (range: Parameters<typeof sliceTimeline>[1], r = rows) => ids(sliceTimeline(r, range));

test("all keeps every row; cfp keeps CFP rows, tie breaker included", () => {
  assert.equal(cut({ preset: "all" }), "abcdef");
  assert.equal(cut({ preset: "cfp" }), "ad");
  const tie = [row("c", "2026-01-20T00:30:00.000Z", true), row("tiebreak", "2026-01-20T00:30:00.000Z", true)];
  assert.equal(cut({ preset: "cfp" }, tie), "ctiebreak");
});
test("last 7 days counts back from the last finished game, not from today, and includes both ends", () => {
  assert.equal(cut({ preset: "last7" }), "cdef");
  assert.equal(cut({ preset: "last7" }, rows.toReversed()), "fedc");
});
test("custom is inclusive, and a reversed pair is swapped", () => {
  assert.equal(cut({ preset: "custom", fromGameId: "b", toGameId: "d" }), "bcd");
  assert.equal(cut({ preset: "custom", fromGameId: "d", toGameId: "b" }), "bcd");
  assert.equal(cut({ preset: "custom", fromGameId: "c", toGameId: "c" }), "c");
});
test("custom ids from another season show everything; empty input stays empty", () => {
  assert.equal(cut({ preset: "custom", fromGameId: "zz", toGameId: "c" }), "abcdef");
  for (const preset of ["all", "cfp", "last7"] as const) assert.equal(cut({ preset }, []), "");
});
```

- [ ] **Step 2: Run.** `npm test` → FAIL, cannot find `@/lib/trend-range`.
- [ ] **Step 3: Implement `sliceTimeline`.** `last7` = `gameDate >= max(gameDate) − 7 × 24h`. It takes no "now": in-season, the last finished game is the useful anchor too (the window is never empty in the gap before the semifinals).
- [ ] **Step 4: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 5: Control.** `npx shadcn@latest add toggle-group` (revert any other file it rewrites). `TrendRangeControl` = `ToggleGroup type="single"` with `aria-label="Games shown"` and the three presets; ignore the empty value Radix sends when the selected item is tapped again; disable "CFP only" when no row is CFP. Then "From" and "To" `Select`s (two columns, full width below `sm`) whose options read `Dec 27, BYU vs GT`, showing the first and last visible row; changing either switches to `custom`. Under it, one sentence: `Showing 28 games, Dec 26 to Jan 2` (the tie breaker row is not counted). Not in the URL; resets on year change by `key={year}`.
- [ ] **Step 6: Chart.** 34 rainbow lines cannot be told apart, and a 34-row tooltip is taller than a phone. So: every player is a 1px `--chart-muted` (`#CBD5E1`) line, and up to five are highlighted on top, 2.5px, in `--chart-1..5` = `#257de0 #f47230 #00b894 #f2a600 #ee7fac` (all six are 9.1 tokens: add them to `globals.css` and `lib/design-tokens.ts` if Part A has not) (passes the dataviz validator on white; four of them are under 3:1, so the legend with visible names and points is required, not optional). `highlights` is a slot array: a player keeps their slot, and so their color, when others are added or removed; a new one takes the first free slot. Default when none chosen: top five of the season's last row (points desc, then id), independent of range.
  - X axis: `dataKey="gameId"` (labels repeat, ids do not), `ticks` = first visible row of each local day, formatted `MMM d`, `interval="preserveStartEnd"`, `minTickGap={24}`, no rotation. Margins `left: 0, right: 12, bottom: 0`.
  - Y domain: `[max(0, min − 1), max + 1]` over visible rows and *all* visible players, integers only.
  - Lines use a function `dataKey` (`(row) => row.points[id]`), `type="linear"`, gray ones `isAnimationActive={false} activeDot={false}`; `dot` only when one row is visible, because a line through one point draws nothing.
  - Tooltip: own `content` listing only highlighted players, sorted by points, under the matchup and date. Text in ink; a colored swatch carries identity.
  - Legend below the chart: swatch, name, points at the last visible row, left to right by points.
  - Height `h-72 sm:h-[28rem]` (miniature `h-56 sm:h-80`), `aspect-auto`. Keep the `redraw` key from Phase 0 only if the chart needs it.
- [ ] **Step 7: Trends page.** One `MultiSelect` (today there are two) with label "Highlight up to five players", `max={5}`; header stacks below `md`, no `gap-24`. Home uses the miniature: default highlights, all games, no range control.
- [ ] **Step 8: Verify in the browser** at 320, 375 and 1280px, 2024 and 2025: each preset draws; tapping a selected preset changes nothing; 2024 "Last 7 days" = the championship and tie breaker, with dots if only one row; From later than To works; "CFP only" highlights the same players and colors as "All"; tooltip by touch stays on screen at the chart's right edge; removing a player recolors nobody; year switch resets. 2025 has one point per game where Duke's Mayo and Holiday share a kickoff.
- [ ] **Step 9: Commit** — `git add -A && git commit -m "feat: trend range control and highlighted points trend"`

---

### Task 6: Phone pass over every route (4.2)

**Files:**
- Use (from 9.1 Part A, do not create): `components/states/empty-state.tsx`
- Modify: `components/ui/{button,select,input}.tsx`, `app/(dashboard)/{page,games/page,games/[gameId]/page,leaderboard/page,predictions/page,admin/page}.tsx`, `components/{leaderboard,games-list,points-trend}.tsx`

**Interfaces:**
- Consumes (9.1 Part A): `EmptyState({ title: string; href?: string; linkLabel?: string })`.

- [ ] **Step 1: Shared primitives.** Sizes already come from 9.1 Part A (`tap-target`: 44px, `Input` `text-base`). Check each caller still fits; change no primitive.
- [ ] **Step 2: Known issues from the spec.** Remove the outer `px-4` on `/games` and `/games/[gameId]` (done on the player page); selects `w-full sm:w-[180px]`; leaderboard row `p-3 sm:p-4` with the badge column `shrink-0` and the name `min-w-0 truncate`; player pills on `/games/[gameId]` `min-h-10`, names truncated, arrows always visible (9.2: nothing only on hover).
- [ ] **Step 3: No false skeletons.** `/games` uses `isLoading` only (today every background refetch flashes skeletons). `Leaderboard` shows a skeleton while loading only, not for an empty result.
- [ ] **Step 4: Empty states**, exact copy:
  - Leaderboard: `Standings start when the first game ends.`
  - Games: `No games yet for this season.`; home with none today: `No games today.` with link `See all games`
  - Player: `No picks yet for this season.`
  - Trend: `The trend starts when the first game ends.`; a failed query shows the error message in `role="alert"` instead.
- [ ] **Step 5: Audit.** For `/`, `/games`, one `/games/<id>`, `/leaderboard`, one `/leaderboard/<id>`, `/trends`, `/predictions`, `/admin` and the sign-in page (Phase 1 designs it: fix overflow and target sizes only), at 320, 375 and 1280px with `?year=2025`, and `/`, `/games`, `/leaderboard`, `/trends` with no year (empty): screenshot, then `document.documentElement.scrollWidth <= innerWidth` is `true`, and list `a, button, [role=radio], [role=combobox]` boxes under the size limits (below `sm`). Fix every hit.
- [ ] **Step 6: Review against `web-design-guidelines`.** Run that skill on the files changed in this plan and fix what it reports, except anything that would reverse a Design decision (note it in the commit body).
- [ ] **Step 7: Verify.** `npm test && npm run typecheck && npm run build` → pass. Retake the Task 3 and 5 shots; nothing regressed.
- [ ] **Step 8: Commit** — `git add -A && git commit -m "feat: phone layout and empty states on every route"`

---

## Found while planning, left for later phases

- 2025 Duke's Mayo Bowl is complete (29–43) with no winner and 32 picks have null points: rerun Update Games after the 3.2 fix.
- `SeasonLink` covers "keep year in URL" for links; `setYear` and remembering the last season are Phase 2 Task 11.
- Standings rows have no `CFP only` total. The chart shows season totals at CFP games (see open question 2).

## Open questions for the owner

All four are answered by the spec's Owner decisions (2026-11-29: five highlighted players, "CFP only" shows season totals, no bottom tab bar, one game card everywhere); kept for the record.

1. **Chart highlights five players (the rest in gray) instead of 34 colored lines.** Recommended: yes; 34 colors cannot be told apart on a phone. The plan assumes yes.
2. **"CFP only": season totals after each CFP game, or points won in CFP games only?** Recommended: season totals, because it matches the leaderboard and the spec's "slice client-side". The plan assumes season totals.
3. **No bottom tab bar.** Recommended: decide again after Phase 6, when the list of destinations is final. The plan assumes none.
4. **One scorebug card replaces the wide card on desktop too.** Recommended: yes, one look and one component. The plan assumes yes.
