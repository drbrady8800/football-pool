# Picks UX and Analytics (4.5, 4.6, 7.1, 7.2, 7.3, 7.5, 7.6, 7.7) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Picks that can no longer score are crossed out, games page across the top of home, max points count only what can still happen, and players can play out "what if", compare themselves with others and see how the pool picked.

**Architecture:** Every rule is a pure module in `lib/`: bracket reachability (`lib/reach.ts`), the lock rule (`lib/pick-lock.ts`), scenarios (`lib/scenario.ts`), comparison (`lib/compare.ts`), pick shares (`lib/pick-summary.ts`) and the games strip (`lib/games-strip.ts`), all built on `lib/scoring.ts` and Phase 2's `lib/cfp.ts`. One public, cached endpoint, `GET /api/scoring?year=`, returns a season's scoring data with picks hidden until lock. The what-if, compare and analysis pages compute everything in the browser from that one cached response, so feedback is instant.

**Tech Stack:** Node 26, Next.js 16.4, React 19.3, TypeScript 7, Tailwind 4, shadcn/Radix, TanStack Query 5, Recharts 3 (not needed here: the only graphic is a split bar in HTML), `date-fns` 4, `node:test` through `tsx`. No new dependencies.

**Spec:** `docs/v2-plan.md` sections 4.5, 4.6, 7.1, 7.2, 7.3, 7.5, 7.6, 7.7, "Owner decisions" and Phase 9 (9.1, 9.2 always-on rules). Not here: 4.1–4.4 and 7.4 (`docs/superpowers/plans/2026-11-29-independent-ui.md`, "the UI plan"), collecting the tiebreaker (Phase 6), the bracket view (5.2). Builds on `docs/superpowers/plans/2026-11-29-phase-2-data-model.md` ("Phase 2").

## Dependencies per task

| Tasks | Needs | Can run |
|---|---|---|
| 1–6 (Part A: pure modules, endpoint, max points) | Phase 2 merged | right after Phase 2, in parallel with 9.5, 9.1 Part A and Phase 3; **merges to `main` as its own PR** (wave 1), so it is the one creator of `lib/reach.ts` and `lib/pick-lock.ts` |
| 7–13 (Part B: pages and cards) | Phase 2, Part A **and the UI plan** merged (its `GameCard`, `pick-state.ts`, `SeasonLink`, `MultiSelect max`; tokens and `EmptyState` at `components/states/empty-state.tsx` come from 9.1 Part A) | after the UI plan; **merges after Phase 5** (Tasks 10, 11, 13 use its `<PicksHidden>`/`<LockCountdown>`; Task 7 updates its `getPickState` callers); Task 8 extends Phase 3's live data (see Cross-phase notes) |

Nothing here needs Phase 5.3 or 6: Phase 2's `resolveMatchups` and placeholder slot rows are enough. Task 3 creates `lib/pick-lock.ts`; Phase 5 later adds `picksWindow`, `canSeePicks` and `formatCountdown` to the same file.

## Global Constraints

- **Frontend (owner):** before writing UI code in Tasks 7–13, invoke the `frontend-design` skill with the Skill tool; before the split bar (Task 12) and the movement and outlook marks (Task 10), also invoke the `dataviz` skill. The UI plan's "Design" section (tokens ink, chalk, goldenrod, turf, miss, drained; Sofia Sans Extra Condensed as `font-display`; "a pick wears its team's color while it can still score") is binding: execute it, do not pick another direction. Use Phase 9.1's tokens where they exist; no hex values outside tokens except team colors.
- **One card everywhere** (owner): every game shown in this plan is the UI plan's `GameCard` (through `PlayerGameCard`, `PickableGameCard`, `InfoGameCard`). **No bottom tab bar** (owner): new pages are items in the existing nav.
- **Results are public; others' picks are hidden until lock** (owner): every new read is `withPublic`; before the season locks, no response and no page reveals another player's pick or tiebreaker guess. Lock = "every pick locks before the first bowl kicks off".
- **9.2, always on, for everyone:** WCAG AA contrast; plain words on every button and label ("Clear all", "Earlier games", never an icon alone); no hover-only or gesture-only action (the strip has buttons as well as swipe); plain-language errors that say what to do next; the pick deadline as a countdown ("Picks lock in 3 days"), no date and time; works at 200% browser zoom. Color is never the only signal: every state also has an icon and a word.
- **9.2 "Bigger text and buttons":** secondary detail is folded behind "More" when the setting is on. Secondary here: split bars on cards, the per-opponent "max swing" numbers, the analysis page's full game list. If Phase 9.2's fold component exists, wrap these in it; otherwise give each wrapper `data-secondary` so 9.2 can fold them by one selector. Nothing in this plan styles itself for that mode.
- Mobile-first: verify at 320, 375 and 1280px with the playwright-cli skill; no horizontal page scroll (the strip and the compare table scroll inside their own box only). Below `sm`, tap targets at least 44px.
- Pure modules (`lib/reach.ts`, `lib/pick-lock.ts`, `lib/scenario.ts`, `lib/compare.ts`, `lib/pick-summary.ts`, `lib/games-strip.ts`) import from `db/` and `lib/server/` with `import type` only; no `process.env`, no `Date.now()` (callers pass `now`). Each has `node:test` tests; UI is thin and verified in the browser ("Light testing only").
- Every handler is `export const METHOD = withX(...)` and listed in `tests/route-access.test.ts` `EXPECTED`; routes select user `columns`, never `from(users)`.
- Links keep the season: `SeasonLink` (UI plan) or `useYearHref()` (Phase 2 Task 11). Use `?year=2025` for browser checks: locally 2025 stops on Jan 3 (Phase 0 dump), so quarterfinals are final, semifinals and championship are pending and some players already have dead picks. 2024 is a finished season; 2026 has no games.
- Copy: sentence case, plain verbs, no middle dots, "1 pt" / "N pts".
- 2 spaces, no trailing commas; do not run `npm run prettier`. Every task ends with `npm test && npm run typecheck` passing (Part B also `npm run build`) and a commit. Shell: `source ~/.nvm/nvm.sh && nvm use >/dev/null &&` before every npm/node command (the default node is v20).
- **Own worktree and database.** Execution runs in `.worktrees/v2-phase-4-7` (branch `v2-phase-4-7`) against its own database `fp_phase47` in the shared `football-pool-postgres` container, never `verceldb`. Any step that writes to it takes `docker exec football-pool-postgres pg_dump -U admin fp_phase47 > .baseline/fp_phase47-<step>.sql` first. Never print or commit values from `.env.local`.

## Review Focus

1. A season before its first kickoff (a new season with picks coming in): no endpoint, page, tooltip or leaderboard row shows another player's pick or tiebreaker guess. → Task 3 (`hideUntilLock` test, standings route), Task 13 check
2. A season with no bracket in its config, or a bracket team name missing from `teams` (2026 until Dec 6; a renamed school): pages load, max points and crossed-out picks fall back to the elimination rule. → Task 1 (`toTeamBracket` test), Task 2
3. A finished game with no winner (2025 Duke's Mayo Bowl, 32 picks): not pending, adds nothing to max points, never an "upset", never a "lock", no crash in compare. → Tasks 2, 5, 6 tests
4. In "what if", changing an earlier playoff pick after picking later rounds: later picks that no longer fit are removed and named in a message, never kept silently or scored. → Task 4 test, Task 10 check
5. Comparing with a player who skipped some games, or with yourself: "No pick" cells, no swing counted for them, and you never appear as your own opponent. → Task 5 test, Task 11

## File Structure

| File | Responsibility |
|---|---|
| `lib/reach.ts` (new) | Which teams can still reach each CFP slot; pick reach; pruning invalid winners |
| `lib/pick-lock.ts` (new; Phase 5 extends it, Phase 6 uses it) | Lock time, `isLocked`, `hideUntilLock` |
| `lib/scenario.ts` (new) | What-if: matchups, pruning, applying, projected standings, URL encoding |
| `lib/compare.ts` (new) | Comparison rows and "can I still pass them" |
| `lib/pick-summary.ts` (new) | Pick counts and shares per game; locks, against-the-crowd, upsets |
| `lib/games-strip.ts` (new) | Day grouping and starting day for the strip |
| `lib/scoring.ts` | Reach-aware `getMaxPoints`, `predictedTotal`, `getChampionshipTotal` null without both scores |
| `db/utils/load-season.ts` | Adds the bracket in team ids |
| `app/api/scoring/route.ts` (new), `lib/api/scoring.ts`, `lib/api/hooks/use-scoring.ts` (new) | The season payload, cached, hidden until lock |
| `tests/fixtures/bracket.ts` (new) | Shared 11-slot bracket and season-data builder for tests |
| `components/games-strip.tsx`, `components/pick-split.tsx`, `components/pass-summary.tsx`, `components/compare-table.tsx` (new) | UI |
| `app/(dashboard)/{compare,analysis}/page.tsx` (new), `predictions/page.tsx` (rewrite) | Pages |

---

## Part A — runs right after Phase 2

### Task 1: Bracket reachability (4.5, 7.2) — needs Phase 2

**Files:**
- Create: `lib/reach.ts`, `tests/fixtures/bracket.ts`
- Test: `tests/reach.test.ts`

**Interfaces:**
- Consumes: `BracketSlot`, `Entrant`, `resolveMatchups` from `@/lib/cfp` (Phase 2).
- Produces:

```ts
type PossibleEntrants = Record<number, [string[], string[]]>      // slot -> teams that can still be on each side
type ReachContext = { eliminatedTeamIds: string[]; possible: PossibleEntrants | null }
type PickReach = "possible" | "winner-out" | "opponent-out"
toTeamBracket(bracket: BracketSlot[], idByName: Record<string, string>): { bracket: BracketSlot[] | null; missing: string[] }
actualSlotWinners(games: { cfpSlot: number | null; isComplete: boolean; winningTeamId: string | null }[]): Partial<Record<number, string>>
possibleEntrants(bracket: BracketSlot[], winners: Partial<Record<number, string>>): PossibleEntrants
canWinSlot(ctx: ReachContext, teamId: string, slot: number): boolean
pickReach(ctx: ReachContext, slot: number, winnerId: string, loserId: string): PickReach
pruneWinners(bracket: BracketSlot[], winners: Partial<Record<number, string>>): { winners: Partial<Record<number, string>>; dropped: number[] }
// tests/fixtures/bracket.ts
BRACKET: BracketSlot[]   // 1:A-B 2:C-D 3:E-F 4:G-H; 5:Q5-w1 6:Q6-w2 7:Q7-w3 8:Q8-w4; 9:w5-w6 10:w7-w8 11:w9-w10
seasonData(o: { results?: Partial<Record<number, string>>; bowls?: ScoringGame[]; picks?: ScoringPick[]; users?: ScoringUser[]; scorePredictions?: Prediction[] }): SeasonScoringData
// one game per slot, id `s${slot}`, cfpSlot, pointValue = getSlotPointValue(slot), teams = resolveMatchups(BRACKET, results)[slot],
// complete with winner when results has the slot; gameDate 2025-12-(10+slot)T18:00:00Z; bracket: BRACKET;
// users default u1 "Zed", u2 "Amy", u3 "Cy"; team ids are the names
```

- [ ] **Step 1: Workspace.** From the main checkout: `git worktree add .worktrees/v2-phase-4-7 -b v2-phase-4-7 <branch holding Phase 2>`; in it `npm install`; copy `/Users/declanbrady/Desktop/football-pool/.env.local` and change the database name in every `POSTGRES_*` URL from `verceldb` to `fp_phase47` with `sed -i ''` (do not print the file). Then:

```bash
docker exec football-pool-postgres createdb -U admin fp_phase47
docker exec -i football-pool-postgres psql -q -U admin fp_phase47 < /Users/declanbrady/Desktop/football-pool/.baseline/db.sql
npm run db:migrate            # applies 0008 and Phase 2's migration (and any later merged ones)
npm run db:seed-mock          # only if 9.5 has landed; refuses unless POSTGRES_URL is localhost
```

  Check: `docker exec football-pool-postgres psql -U admin fp_phase47 -c "select season, count(*) filter (where cfp_slot is not null and not is_complete) from games group by 1"` → 2025 has 3 pending slots, 2024 has 0. Add `.baseline/` to this worktree's `.gitignore` if missing.
- [ ] **Step 2: Write the failing tests** in `tests/reach.test.ts` (fixture as in Interfaces)

```ts
test("sides list every team that could still get there, in bracket order", () => {
  const p = r.possibleEntrants(BRACKET, {});
  assert.deepEqual(p[5], [["Q5"], ["A", "B"]]);
  assert.deepEqual(p[9], [["Q5", "A", "B"], ["Q6", "C", "D"]]);
  assert.equal(p[11][0].length + p[11][1].length, 12);
});
test("a result narrows every side it feeds", () => {
  const p = r.possibleEntrants(BRACKET, { 1: "B", 5: "B" });
  assert.deepEqual([p[5][1], p[9][0]], [["B"], ["B"]]);
  assert.deepEqual(p[11][0], ["B", "Q6", "C", "D"]);
});
test("canWinSlot and pickReach: winner out, opponent out, both fine; without a bracket, elimination decides", () => {
  const ctx = { eliminatedTeamIds: ["A", "Q5"], possible: r.possibleEntrants(BRACKET, { 1: "B", 5: "B" }) };
  assert.equal(r.canWinSlot(ctx, "B", 9), true);
  assert.equal(r.canWinSlot(ctx, "A", 9), false);
  assert.equal(r.canWinSlot(ctx, "Navy", 11), false);           // never in the bracket
  assert.equal(r.canWinSlot(ctx, "C", 10), false);              // wrong half
  assert.equal(r.pickReach(ctx, 9, "Q5", "C"), "winner-out");
  assert.equal(r.pickReach(ctx, 9, "C", "Q5"), "opponent-out");
  assert.equal(r.pickReach(ctx, 9, "C", "B"), "possible");
  assert.equal(r.pickReach(ctx, 9, "B", "A"), "opponent-out");  // same side as the winner
  const flat = { eliminatedTeamIds: ["A"], possible: null };
  assert.deepEqual([r.canWinSlot(flat, "A", 9), r.canWinSlot(flat, "Navy", 9), r.pickReach(flat, 9, "C", "A")], [false, true, "opponent-out"]);
});
test("actual winners come from complete slotted games with a winner only", () => {
  const g = (cfpSlot: number | null, isComplete: boolean, winningTeamId: string | null) => ({ cfpSlot, isComplete, winningTeamId });
  assert.deepEqual(r.actualSlotWinners([g(1, true, "A"), g(2, false, "C"), g(3, true, null), g(null, true, "Z")]), { 1: "A" });
});
test("pruning keeps winners that play in their slot, slot by slot, and lists the rest", () => {
  assert.deepEqual(r.pruneWinners(BRACKET, { 1: "A", 5: "A", 9: "A", 11: "A" }), { winners: { 1: "A", 5: "A", 9: "A", 11: "A" }, dropped: [] });
  assert.deepEqual(r.pruneWinners(BRACKET, { 1: "B", 5: "A", 9: "A" }), { winners: { 1: "B" }, dropped: [5, 9] });
});
test("team bracket: names become ids; one unknown name means no bracket", () => {
  const ids = Object.fromEntries(["A", "B", "C", "D", "E", "F", "G", "H", "Q5", "Q6", "Q7", "Q8"].map((n) => [n, `id-${n}`]));
  const t = r.toTeamBracket(BRACKET, ids);
  assert.deepEqual(t.bracket![0].entrants, [{ team: "id-A" }, { team: "id-B" }]);
  assert.deepEqual(t.bracket![8].entrants, BRACKET[8].entrants);
  const { Q8: _, ...short } = ids;
  assert.deepEqual(r.toTeamBracket(BRACKET, short), { bracket: null, missing: ["Q8"] });
});
```

- [ ] **Step 3: Run.** `npm test` → FAIL, cannot find `@/lib/reach`.
- [ ] **Step 4: Implement `lib/reach.ts`.** `possibleEntrants`: a side `{team}` is `[team]`; `{winnerOf: f}` is `[winners[f]]` when known, else both of `f`'s sides concatenated; memoize per slot so input order does not matter. An actual winner that is not on its slot's sides is still used (results are truth). `canWinSlot`: with `possible`, the team is on either side of the slot; without, it is not eliminated. `pickReach` checks the winner first, then that the loser is on the other side. `pruneWinners` walks slots ascending and keeps a winner only if it equals a non-null team of `resolveMatchups(bracket, kept)[slot]`. `lib/reach.ts` imports nothing from `lib/scoring.ts` but types (no import cycle).
- [ ] **Step 5: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: which teams can still reach each playoff game"`

---

### Task 2: Max points that can still happen, and the tiebreaker guess (7.2, 7.3) — needs Phase 2

**Files:**
- Modify: `lib/scoring.ts`, `lib/types.ts`, `db/utils/load-season.ts`, `tests/scoring.test.ts`

**Interfaces:**
- Consumes: Task 1; `getSeasonConfig` (Phase 2); `ScoringGame.cfpSlot`, `.pointValue` (Phase 2).
- Produces:

```ts
SeasonScoringData gains bracket?: BracketSlot[] | null        // team ids; absent or null = elimination rule
getMaxPoints(args: { currentPoints: number; pendingPicks: { winningTeamId: string; pointValue: number; cfpSlot: number | null }[];
  reach: ReachContext; tiebreakOpen: boolean }): number
getChampionshipTotal(games): number | null                     // null unless complete with both scores
reachContext(games: ScoringGame[], bracket: BracketSlot[] | null): ReachContext
  // { eliminatedTeamIds: getEliminatedTeamIds(games), possible: bracket && possibleEntrants(bracket, actualSlotWinners(games)) }
Standing gains predictedTotal?: number | null                  // the player's championship total guess
```

- [ ] **Step 1: Write the failing tests** in `tests/scoring.test.ts` (update Phase 2's `getMaxPoints` fixtures to the new argument shape, `reach: { eliminatedTeamIds: [...], possible: null }`, `tiebreakOpen: true`; their expected values stay)

```ts
test("max points: a pending playoff pick counts only if its team can still win that game", () => {
  const data = seasonData({ results: { 1: "B", 2: "C", 3: "E", 4: "G", 5: "B", 6: "C", 7: "Q7", 8: "Q8" },
    picks: [pick("u1", "s9", "B"), pick("u1", "s11", "A"), pick("u1", "s10", "C"), pick("u1", "s5", "B", 2)] });
  assert.equal(by(s.computeStandings(data), "u1").maxPoints, 2 + 3);   // s9 B counts; s11 A is out; s10 C is in the other half
});
test("max points: the tiebreaker's 4 only while the final total is unknown, and only with a guess", () => {
  const data = seasonData({ results: {}, picks: [pick("u1", "s1", "A"), pick("u2", "s1", "B")], scorePredictions: [{ userId: "u1", score: 50 }] });
  const r = s.computeStandings(data);
  assert.deepEqual([by(r, "u1").maxPoints, by(r, "u2").maxPoints], [1 + 4, 1]);
});
test("a finished game without a winner adds nothing and is not pending", () => {
  const r = s.computeStandings({ users, games: [game("1", { winningTeamId: null })], picks: [pick("u1", "1", "h1")], scorePredictions: [] });
  assert.equal(by(r, "u1").maxPoints, 0);
});
test("no bracket: elimination decides, as before", () => {
  const data = { ...seasonData({ results: { 1: "B" }, picks: [pick("u1", "s5", "A"), pick("u1", "s9", "Navy")] }), bracket: null };
  assert.equal(by(s.computeStandings(data), "u1").maxPoints, 3);       // A eliminated; Navy not eliminated
});
test("championship total needs both scores; predictedTotal is the guess or null", () => {
  assert.equal(s.getChampionshipTotal([game("1", { cfpSlot: 11, pointValue: 4, awayTeamScore: null })]), null);
  const r = s.computeStandings({ users, games: [game("1")], picks: [pick("u1", "1", "h1", 1), pick("u2", "1", "h1", 1)],
    scorePredictions: [{ userId: "u1", score: 52 }] });
  assert.deepEqual([by(r, "u1").predictedTotal, by(r, "u2").predictedTotal], [52, null]);
});
```

  (`seasonData` and the bracket fixture come from `tests/fixtures/bracket.ts`; picks there use team names as ids.)
- [ ] **Step 2: Run.** `npm test` → FAIL on the new tests.
- [ ] **Step 3: Implement.** `computeStandings` builds `reachContext(games, data.bracket ?? null)` once. Pending = not complete (a complete game without a winner is not pending). `tiebreakOpen` = `getChampionshipTotal(games) === null` and the player has a score prediction. Delete `CFP_GAME_COUNT` if Phase 2 left it. `loadSeasonScoringData` reads `getSeasonConfig(season)?.bracket`, looks up the ids of its team names (`select id, name from teams where name in (...)`), and passes `toTeamBracket`; when `missing` is not empty it logs one `console.warn` naming them and uses `bracket: null`.
- [ ] **Step 4: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 5: Verify on `fp_phase47`** with `npm run dev -- -p 3047` on this branch and on its base: `curl -s "localhost:3047/api/standings?year=$y" | jq -S '[.standings[]|{key:.userId,value:[.points,.maxPoints]}]|from_entries'` for 2024 and 2025, saved before and after. Expected: 2024 identical; 2025 points identical, `maxPoints` equal or lower, and for two lowered players the drop equals their unreachable pending picks plus 4 if they have no guess (check by SQL on their picks). Paste the summary in the commit body.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "fix: max points count only picks that can still score"`

---

### Task 3: Lock rule and the season payload (7.3, 7.5, 7.6, 7.7) — needs Phase 2

**Files:**
- Create: `lib/pick-lock.ts`, `app/api/scoring/route.ts`, `lib/api/scoring.ts`, `lib/api/hooks/use-scoring.ts`
- Modify: `lib/api/query-keys.ts`, `app/api/standings/route.ts`, `tests/route-access.test.ts`, `lib/types.ts`
- Test: `tests/pick-lock.test.ts`

**Interfaces:**
- Consumes: `loadSeasonScoringData` (Task 2), `seasonTag` (Phase 2 Task 9), `parseSeasonParam` (Phase 3 Task 2).
- Produces:

```ts
// lib/pick-lock.ts — created here (Part A merges first); Phase 5 adds picksWindow, canSeePicks, formatCountdown to it
getLockAt(games: { gameDate: Date | string }[]): Date | null           // earliest kickoff of the season
isLocked(games: { gameDate: Date | string }[], now: Date): boolean      // lockAt !== null && now >= lockAt
hideUntilLock<T extends { games: { gameDate: Date | string }[]; picks: unknown[]; scorePredictions: unknown[] }>(
  data: T, now: Date): { locked: boolean; lockAt: string | null; data: T }  // before lock: picks [] and scorePredictions []
// lib/types.ts
type SeasonPick = ScoringPick & { losingTeamId: string }
type TeamSummary = { id: string; name: string; abbreviation: string; logoUrl: string; primaryColor: string }
type SeasonPayload = SeasonScoringData & { season: number; locked: boolean; lockAt: string | null; picks: SeasonPick[]; teams: TeamSummary[] }
// GET /api/scoring?year= -> SeasonPayload (withPublic)
getSeasonScoring(year: number): Promise<SeasonPayload>; useSeasonScoring(year: number)
queryKeys.scoring.season(season) -> ["scoring", season]
```

- [ ] **Step 1: Write the failing tests** in `tests/pick-lock.test.ts`, and add `"scoring": { GET: "withPublic" }` to `EXPECTED` in `tests/route-access.test.ts`

```ts
const g = (d: string) => ({ gameDate: d });
const games = [g("2025-12-20T17:00:00Z"), g("2025-12-13T17:00:00Z")];
test("locks at the season's first kickoff; no games, no lock", () => {
  assert.equal(getLockAt(games)!.toISOString(), "2025-12-13T17:00:00.000Z");
  assert.equal(getLockAt([]), null);
  assert.equal(isLocked(games, new Date("2025-12-13T16:59:59.999Z")), false);
  assert.equal(isLocked(games, new Date("2025-12-13T17:00:00.000Z")), true);
  assert.equal(isLocked([], new Date()), false);
});
test("before lock, nobody's picks or guesses leave the server; games and players do", () => {
  const data = { games, users: [{ id: "u1", name: "A" }], picks: [{ userId: "u1" }], scorePredictions: [{ userId: "u1", score: 50 }] };
  const before = hideUntilLock(data, new Date("2025-12-01T00:00:00Z"));
  assert.deepEqual([before.locked, before.lockAt, before.data.picks, before.data.scorePredictions, before.data.users.length],
    [false, "2025-12-13T17:00:00.000Z", [], [], 1]);
  assert.equal(hideUntilLock(data, new Date("2026-01-01T00:00:00Z")).data, data);
});
```

- [ ] **Step 2: Run.** `npm test` → FAIL (missing module; route table differs).
- [ ] **Step 3: Implement.** `lib/pick-lock.ts` as above. Route: `parseSeasonParam(searchParams.get("year"))` (created by Phase 3 Task 2; if it has not merged yet, create exactly its signature and 400 message in `lib/server/season-param.ts`); on `!ok` return `result.response`. Load in `unstable_cache` keyed `["season-scoring", String(season)]`, `tags: [seasonTag(season)]`, `revalidate: 300`: `loadSeasonScoringData` plus picks' `losingTeamId` and the `TeamSummary` of every team in the season's games, picks and bracket. `users` = players with at least one pick in the season. Then `hideUntilLock(data, new Date())` outside the cache (the cache must not freeze "now"). 500 → `{ error: "Couldn't load the season. Reload the page to try again." }`. `invalidateSeason` also invalidates `["scoring", season]` (and, once Phase 3 has split it, `invalidateSeasonResults` does, so live finals refresh this payload).
- [ ] **Step 4: Standings hide guesses before lock.** In `app/api/standings/route.ts` GET, when `!isLocked(data.games, new Date())`, pass `scorePredictions: []` to `computeStandings` (players still listed at 0, Phase 2). Phase 2's `getSeasonStandings` exposes no guesses and needs no change.
- [ ] **Step 5: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 6: Verify** on `fp_phase47`: `curl -s localhost:3047/api/scoring?year=2025 | jq '{locked, n: (.picks|length), b: (.bracket|length), t: (.teams|length)}'` → `locked: true`, picks equal `select count(*) from picks where season = 2025`, `b: 11`. `?year=2026` → `locked: false`, `picks: []`, `bracket` null or 11. `?year=abc` → 400. For the unlocked case with picks: `pg_dump` first, then `update games set game_date = game_date + interval '2 years' where season = 2025`, curl → `picks: []`, `scorePredictions: []`, and `/api/standings?year=2025` has `predictedTotal: null` for everyone; restore the dump.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat: season scoring payload, hidden until picks lock"`

---

### Task 4: Scenarios (7.1, 7.5) — needs Phase 2

**Files:**
- Create: `lib/scenario.ts`
- Modify: `lib/scoring.ts` (only if `hypothetical` is removed, see Step 4)
- Test: `tests/scenario.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2; `computeStandings`; `rankByPoints` (Phase 2).
- Produces:

```ts
type Scenario = { winners: Record<string, string>; finalScore: { home: number; away: number } | null }   // gameId -> teamId
type ProjectedStanding = Standing & { rank: number; tied: boolean; rankNow: number; move: number;   // move > 0 = up
  outlook: "clinched" | "eliminated" | null }                                                         // about first place
scenarioMatchups(data: SeasonScoringData, winners: Record<string, string>): Record<string, [string | null, string | null]>  // pending games only
pruneScenario(data: SeasonScoringData, scenario: Scenario): { scenario: Scenario; removed: { gameId: string; teamId: string }[] }
applyScenario(data: SeasonScoringData, scenario: Scenario): SeasonScoringData
projectStandings(data: SeasonScoringData, scenario: Scenario): ProjectedStanding[]
encodeScenario(s: Scenario): URLSearchParams        // w=<gameId>.<teamId>_<gameId>.<teamId>, fs=<home>-<away>
decodeScenario(params: URLSearchParams, data: SeasonScoringData): Scenario   // drops malformed parts and game ids not in data; does not prune
```

- [ ] **Step 1: Write the failing tests** in `tests/scenario.test.ts` (base: `results` 1–8 = `B, C, E, G, B, C, Q7, G`, so slot 9 is B–C and slot 10 is Q7–G; plus one pending bowl `b1` with teams `h`/`a`)

```ts
test("later playoff games get the teams the scenario sends there", () => {
  assert.deepEqual(sc.scenarioMatchups(base, {}).s9, ["B", "C"]);
  assert.deepEqual(sc.scenarioMatchups(base, { s9: "C" }).s11, ["C", null]);
  assert.deepEqual(sc.scenarioMatchups(base, {}).b1, ["h", "a"]);
  assert.equal(sc.scenarioMatchups(base, {}).s1, undefined);           // finished games are not listed
});
test("changing an earlier pick removes later ones that no longer fit, and says which", () => {
  const r = sc.pruneScenario(base, { winners: { s9: "B", s10: "G", s11: "C" }, finalScore: null });
  assert.deepEqual(r.removed, [{ gameId: "s11", teamId: "C" }]);
  assert.deepEqual(r.scenario.winners, { s9: "B", s10: "G" });
});
test("a winner for a finished game, or a team not in the game, is dropped", () => {
  const r = sc.pruneScenario(base, { winners: { s1: "A", b1: "zz", s9: "A" }, finalScore: null });
  assert.deepEqual(r.scenario.winners, {});
  assert.equal(r.removed.length, 3);
});
test("a scenario winner scores every pick on that game the game's value, and nothing else changes", () => {
  const data = { ...base, picks: [pick("u1", "s9", "C"), pick("u2", "s9", "B"), pick("u1", "b1", "h")] };
  const out = sc.applyScenario(data, { winners: { s9: "C" }, finalScore: null });
  assert.deepEqual(out.picks.map((p) => p.pointsEarned), [3, 0, null]);
  assert.deepEqual(out.games.find((g) => g.id === "s9")!.winningTeamId, "C");
  assert.equal(out.games.find((g) => g.id === "s11")!.homeTeamId, "C");
  assert.equal(data.picks[0].pointsEarned, null);                       // input untouched
});
test("the final's score only counts with the champion picked; then the tiebreaker works like the real one", () => {
  const data = { ...base, scorePredictions: [{ userId: "u1", score: 50 }], picks: [pick("u1", "b1", "h"), pick("u2", "b1", "a")] };
  const w = { s9: "C", s10: "G", s11: "C" };
  const tb = (finalScore: Scenario["finalScore"], winners: Record<string, string>) =>
    sc.projectStandings(data, { winners, finalScore }).find((x) => x.userId === "u1")!.predictionPoints;
  assert.equal(tb({ home: 30, away: 20 }, w), 4);
  assert.equal(tb(null, w), 0);
  assert.equal(tb({ home: 30, away: 20 }, { s9: "C" }), 0);
});
test("projection: rank movement, clinched and eliminated, all about first place", () => {
  // u1 leads u2 by 1 and u3 by 6; only b1 (1 pt) and s9 (3 pts) are left; u2 picked both, u1 neither
  const p = sc.projectStandings(lead, { winners: { b1: "h", s9: "C" }, finalScore: null });
  const m = Object.fromEntries(p.map((x) => [x.userId, [x.rank, x.move, x.outlook]]));
  assert.deepEqual(m, { u2: [1, 1, "clinched"], u1: [2, -1, "eliminated"], u3: [3, 0, "eliminated"] });
});
test("URL round trip; junk is dropped", () => {
  const s0 = { winners: { s9: "C", b1: "h" }, finalScore: { home: 30, away: 20 } };
  assert.deepEqual(sc.decodeScenario(sc.encodeScenario(s0), base), s0);
  assert.deepEqual(sc.decodeScenario(new URLSearchParams("w=nope.C_s9_._s10.G&fs=3-x"), base), { winners: { s10: "G" }, finalScore: null });
});
```

  Build `lead` in the file so the comment holds (u1, u2, u3 with completed bowl picks giving 10, 9, 4 points; u2 picked `h` on b1 and `C` on s9; slots 10–11 decided in `results` or absent from picks so nothing else is open).
- [ ] **Step 2: Run.** `npm test` → FAIL, cannot find `@/lib/scenario`.
- [ ] **Step 3: Implement.** `scenarioMatchups`: bowls keep their teams; slotted games use `resolveMatchups(data.bracket, { ...actualSlotWinners(games), ...scenario winners by slot })`, falling back to the row's teams when there is no bracket. `pruneScenario`: drop complete games and unknown ids, then for slotted games use `pruneWinners` on the merged map (a dropped slot's game id and team go to `removed`), then bowls must be one of their two teams. `applyScenario` (after pruning): every pending slot gets its `scenarioMatchups` teams (entrant 0 = home); each kept game becomes complete with that winner; its picks get `pointValue` or 0; the championship gets `finalScore` only when it has a scenario winner; returns new arrays, input untouched. `projectStandings`: `computeStandings` on the data and on the applied data; `rankByPoints` for both; `outlook` = `"clinched"` when this player's projected points exceed every other player's projected `maxPoints`, `"eliminated"` when their `maxPoints` is below another player's points, else null.
- [ ] **Step 4: Remove the server hypothetical.** `grep -rn "hypothetical" app lib components` on this branch: if only `/api/standings` POST, `useHypotheticalStandings`, `getHypotheticalStandings`, `queryKeys.standings.hypothetical` and `computeStandings`'s option use it, delete them in Task 10 (not here: the old page still calls them). If another merged phase calls `computeStandings(…, { hypothetical })`, keep the option and note it: Phase 3's `buildScoreboard` (`lib/scoreboard.ts`, "if games ended now") does, so the option stays.
- [ ] **Step 5: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: pure what-if scenarios with projected standings"`

---

### Task 5: Comparison (7.6) — needs Phase 2

**Files:**
- Create: `lib/compare.ts`
- Test: `tests/compare.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 4 (`Scenario`, `scenarioMatchups`); `getTiebreakResults`, `computeStandings`.
- Produces:

```ts
type CompareRow = { gameId: string; status: "pending" | "final"; pointValue: number; winningTeamId: string | null;
  picks: Record<string, string | null>; differs: boolean }       // null = no pick
type Outlook = "ahead" | "can-pass" | "can-tie" | "out-of-reach"
type PassPlan = { opponentId: string; gap: number;                  // their points minus mine, now
  bestSwing: number; outlook: Outlook;
  needed: { gameId: string; teamId: string; pointValue: number }[]; needsTiebreak: boolean;
  scenario: Scenario }                                               // needed games plus the feeder games that bring my team there
compareRows(data: SeasonScoringData, userIds: string[]): CompareRow[]
passPlan(data: SeasonScoringData, meId: string, opponentId: string): PassPlan | null    // null when meId === opponentId
```

- [ ] **Step 1: Write the failing tests** in `tests/compare.test.ts`

```ts
test("rows: pending first, then finished, each by date; only games either player picked; differing marked", () => {
  const rows = c.compareRows(data, ["u1", "u2"]);
  assert.deepEqual(rows.map((r) => [r.gameId, r.status, r.differs]), [["b2", "pending", true], ["b3", "pending", false], ["b1", "final", true]]);
  assert.deepEqual(rows[0].picks, { u1: "h2", u2: null });
});
test("bowls only: the fewest games, biggest first, that get me past them", () => {
  // u2 leads by 1; b4 (2 pts), b5 (1), b6 (1) pending with different picks
  const p = c.passPlan(bowls, "u1", "u2")!;
  assert.deepEqual([p.gap, p.bestSwing, p.outlook, p.needed.map((n) => n.gameId)], [1, 4, "can-pass", ["b4"]]);
  assert.deepEqual(p.scenario.winners, { b4: p.needed[0].teamId });
});
test("equal swing ties, smaller swing is out of reach, a lead is ahead", () => {
  assert.equal(c.passPlan(withGap(4), "u1", "u2")!.outlook, "can-tie");
  assert.equal(c.passPlan(withGap(5), "u1", "u2")!.outlook, "out-of-reach");
  assert.equal(c.passPlan(withGap(-2), "u1", "u2")!.outlook, "ahead");
  assert.equal(c.passPlan(bowls, "u1", "u1"), null);
});
test("bracket: my champion has to win the semifinal too, and the plan says so", () => {
  // u1: C wins s9 and s11; u2: B wins s9 and s11; u2 leads by 6
  const p = c.passPlan(bracketCase, "u1", "u2")!;
  assert.deepEqual([p.bestSwing, p.outlook, p.needed.map((n) => n.gameId)], [7, "can-pass", ["s11", "s9"]]);
  assert.deepEqual(p.scenario.winners, { s9: "C", s11: "C" });
});
test("when my pick is out, the best case still keeps their pick from winning", () => {
  // u1 picked A for s11 (out); u2 picked B for s11; s9 is B-C
  assert.equal(c.passPlan(deadCase, "u1", "u2")!.bestSwing, 0);
});
test("tiebreak can be the difference; a finished game with no winner never counts", () => {
  const p = c.passPlan(tieCase, "u1", "u2")!;                       // gap 3, neither has a pending pick, guesses 50 vs 70, final pending
  assert.deepEqual([p.bestSwing, p.outlook, p.needsTiebreak, p.needed], [4, "can-pass", true, []]);
});
```

  Build each fixture in the file from `seasonData` so the comments hold; no fixture but `tieCase` has guesses; `tieCase` includes a complete bowl without a winner where both picked differently.
- [ ] **Step 2: Run.** `npm test` → FAIL.
- [ ] **Step 3: Implement.** `bestSwing` = bowls: for each pending bowl, `max over its two teams w of (mine == w ? v : 0) − (theirs == w ? v : 0)`; playoff: enumerate every consistent way the pending slots can finish (each pending slot's winner is one of its two teams from `resolveMatchups` over actual plus chosen winners, slots ascending; at most 2^11 leaves) and take the best total of the same difference; plus, when the final total is unknown, `max over T in 0..200 of getTiebreakResults(all guesses, T)[me].points − [them].points` (missing = 0). Ties between equal best completions: fewer games where my pick must win, then lower slot numbers. `outlook`: gap < 0 → `"ahead"`; bestSwing > gap → `"can-pass"`; equal → `"can-tie"`; else `"out-of-reach"`. `needed`: in the best completion, games where my pick wins and theirs does not, by value desc then date, the shortest prefix whose sum exceeds the gap (equals it for `can-tie`); if the games alone cannot, all of them and `needsTiebreak: true`. `scenario.winners` = the needed games plus, recursively, each pending feeder slot whose best-completion winner is the team a needed game's winner came through (in the test, s9 for C's s11; s10 is not included); `finalScore` null.
- [ ] **Step 4: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: pure player comparison and what it takes to pass"`

---

### Task 6: Pick shares (7.7) — needs Phase 2

**Files:**
- Create: `lib/pick-summary.ts`
- Test: `tests/pick-summary.test.ts`

**Interfaces:**
- Produces:

```ts
type TeamShare = { teamId: string; count: number; share: number }   // share 0..1
type GameSummary = { gameId: string; pickers: number; teams: TeamShare[] }   // count desc, then teamId
summarizePicks(data: SeasonScoringData): Record<string, GameSummary>   // games with at least one pick
cardSplit(summary: GameSummary | undefined, homeId: string | null, awayId: string | null): { home: number; away: number; other: number; pickers: number }
type Highlights = {
  locks: { gameId: string; teamId: string; share: number }[];            // pending, pickers >= 5, top share >= 0.8; share desc, then date; max 5
  againstTheCrowd: { gameId: string; teamId: string; userIds: string[]; share: number }[];  // pending, share <= 0.2; share asc, then date; max 5
  upsets: { gameId: string; teamId: string; count: number; pickers: number; share: number }[]  // final with winner, winner share < 0.5; share asc; max 5
}
pickHighlights(data: SeasonScoringData, summaries: Record<string, GameSummary>): Highlights
```

- [ ] **Step 1: Write the failing tests** in `tests/pick-summary.test.ts`: counts and shares for a two-team bowl (3 vs 1 → `0.75`, `0.25`), sort and tie order by `teamId`, unpicked game absent; `cardSplit` on a semifinal where picks name B, C and A → `{ home, away, other: 1 }` with the row's teams B and C, and `undefined` summary → all zeros; locks need 5 pickers (4 of 4 is not a lock) and 0.8 (exactly 0.8 is); against-the-crowd lists the minority's user ids; an upset whose winner nobody picked has `share: 0` and comes first; the complete no-winner game is in neither `upsets` nor `locks`; a finished game is never a lock.
- [ ] **Step 2: Run.** `npm test` → FAIL.
- [ ] **Step 3: Implement** as typed; "date" = the game's `gameDate`.
- [ ] **Step 4: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: pure pick shares and highlights"`

---

## Part B — after the UI plan is merged

Before Task 7: merge the branch holding the UI plan (or `main`, once it is there) into `v2-phase-4-7`; if the UI plan has not landed, stop. Run `npm test && npm run typecheck && npm run build`.

### Task 7: Cross out picks that can't score (4.5) — needs Phase 2 + UI plan

**Files:**
- Modify: `lib/pick-state.ts`, `tests/pick-state.test.ts`, `components/game-card/{game-card,player-game-card}.tsx`, `app/(dashboard)/leaderboard/[userId]/page.tsx`, and every other `getPickState`/`groupPicks` caller on `main` (Phase 5's `components/bracket/*`: pass `reachContext(games, bracket)` instead of the eliminated ids)

**Interfaces:**
- Consumes: Task 1 (`ReachContext`, `canWinSlot`, `pickReach`), Task 2 (`reachContext` from `@/lib/scoring`), Task 3 (`useSeasonScoring`); UI plan `getPickState`, `groupPicks`, `PickGame`, `GameCard`.
- Produces (the UI plan's third parameter changes from `eliminatedTeamIds: string[]` to a `ReachContext`):

```ts
getPickState(game: PickGame, pickedTeamId: string, ctx: ReachContext): PickState
groupPicks<T extends Sortable>(picks: T[], ctx: ReachContext): { alive: T[]; dead: T[]; finished: T[] }
opponentOut(game: PickGame, pick: { winningTeamId: string; losingTeamId: string }, ctx: ReachContext): boolean
GameCardProps.pick gains opponentOut?: Team                // shown only while the pick is alive
```

- [ ] **Step 1: Tests.** In `tests/pick-state.test.ts` replace each `eliminatedTeamIds` argument `xs` with `{ eliminatedTeamIds: xs, possible: null }` (results unchanged), then add: with `possibleEntrants(BRACKET, { 1: "B", 5: "B" })`, a pending slot-9 pick of `A` is `"dead"`, of `C` is `"alive"`, a slot-10 pick of `C` (wrong half, not eliminated) is `"dead"`, a bowl pick of an eliminated team stays `"alive"`; `opponentOut` is true for slot 9 picked `C` over `A`, false over `B`, false for a bowl, false once the game is complete.
- [ ] **Step 2: Run** `npm test` → FAIL. **Step 3: Implement**: dead = pending, `cfpSlot !== null` and `!canWinSlot(ctx, picked, cfpSlot)`; `opponentOut` = pending slot game and `pickReach(...) === "opponent-out"`.
- [ ] **Step 4: Card** (frontend-design first). Inside the UI plan's single `data-[pick-state=dead]` block only: the picked team's label gets `line-through`, the card gets the drained surface and muted text, and the status line reads, with the X icon, `Out, 3 pts lost` (`1 pt lost`, value = `game.pointValue`). When `pick.opponentOut` is set and the pick is alive, a line under the date: `{opponent label} is out. Your pick can still win.` (abbreviation below the `@2xs` container width, full name above). No new colors.
- [ ] **Step 5: Player page.** Replace the `useEliminatedTeams` fetch with `useSeasonScoring(year)` and `reachContext(data.games, data.bracket)`; pass `opponentOut` as the picked loser's `Team` (from the pick row's `losingTeam`). Delete `useEliminatedTeams` and its API helper if nothing else imports them.
- [ ] **Step 6: Verify** at 320, 375, 1280px, `/leaderboard/<id>?year=2025`: find by SQL a player whose semifinal or championship pick lost a quarterfinal → that card is in "Out", crossed out, `Out, 3 pts lost` (or `4 pts`); a player whose picked semifinal opponent is out but winner alive → alive, with the opponent line; the header's "Up to N more" equals the leaderboard's `maxPoints − points` (Task 2). 2024: everything Finished. Grayscale screenshot: dead, lost and alive still differ by icon and word.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat: cross out picks that can no longer score"`

---

### Task 8: Games strip at the top of home (4.6) — needs Phase 2 + UI plan; coordinate with 3.3

**Files:**
- Create: `lib/games-strip.ts`, `components/games-strip.tsx`
- Modify: `app/(dashboard)/page.tsx`
- Test: `tests/games-strip.test.ts`

**Interfaces:**
- Produces:

```ts
type DayGroup<G> = { day: string; games: G[] }        // day = yyyy-MM-dd in timeZone
groupByDay<G extends { id: string; gameDate: Date | string }>(games: G[], timeZone: string): DayGroup<G>[]   // days asc; games by time, then id
startDayIndex(groups: DayGroup<{ gameDate: Date | string; isComplete: boolean }>[], now: Date, timeZone: string): number
dayLabel(day: string, now: Date, timeZone: string): string   // "Today" | "Tomorrow" | "Yesterday" | "Sat, Dec 27"
<GamesStrip games={GameWithTeams[]} />
```

- [ ] **Step 1: Write the failing tests** in `tests/games-strip.test.ts`: in `America/Chicago`, `2026-01-03T01:00:00Z` lands on `2026-01-02`; two games at one kickoff order by id; `startDayIndex` picks (1) the day of the earliest game that has started and is not complete, even if that was yesterday local, (2) else today's group, (3) else the first group after today, (4) else the last group, and `[]` → `-1`; `dayLabel` for today, tomorrow, yesterday and `"2025-12-27"` → `"Sat, Dec 27"`. Use `Intl.DateTimeFormat` with `timeZone` for the day key (no new dependency).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test && npm run typecheck` → pass.
- [ ] **Step 5: Component** (frontend-design first). A labelled region `aria-label="Games by day"`: one row that scrolls sideways inside itself (`overflow-x-auto`, `snap-x snap-mandatory`, `overscroll-x-contain`, scrollbar hidden only where the buttons are shown), one `<section>` per day with its `dayLabel` in `font-display` above its cards; each card is the UI plan's `InfoGameCard` at `w-[9.5rem] shrink-0 snap-start`, linking to `/games/[id]`. On mount, scroll the `startDayIndex` group to the start (instant, no smooth scroll on load). "Earlier games" and "Later games" buttons (44px, words and chevrons) under the row scroll by one day and are disabled at the ends. Viewer's time zone from `Intl.DateTimeFormat().resolvedOptions().timeZone` (home is a client page).
- [ ] **Step 6: Home.** The strip goes first on `/`, above the leaderboard card; the bottom "Today's Games" list goes. No games: 9.1's `EmptyState` `No games yet for this season.` **Live (Phase 3, merged first):** cards of live games take score and status from `useScoreboard(season)` merged over `useGames` by game id (the card already prints `Live {formatLiveStatus}`), `startDayIndex` treats `displayStatus(game, now) === "live"` as started, and Phase 3's `ScoreboardStrip` renders nothing on `/` (`usePathname() === "/"`; it keeps querying, so the visit still triggers sync).
- [ ] **Step 7: Verify** at 320, 375, 1280px: `/?year=2025` opens on Jan 3's day (the last with results, as nothing is in progress and no game is today), the semifinals are one tap on "Later games" away; swipe and buttons both work; keyboard: Tab reaches the buttons and each card; `/?year=2024` opens on the last day; `/` (2026) shows the empty text. With 9.5's mock season: the in-progress game's day is shown first. Page `scrollWidth <= innerWidth`.
- [ ] **Step 8: Commit** — `git add -A && git commit -m "feat: page through games at the top of home"`

---

### Task 9: Show the tiebreaker guess (7.3) — needs Phase 2 + UI plan

**Files:**
- Modify: `components/leaderboard.tsx`, `app/(dashboard)/leaderboard/[userId]/page.tsx`

**Interfaces:**
- Consumes: `Standing.predictedTotal`, `predictionDifference` (Task 2), hidden before lock (Task 3).

- [ ] **Step 1: Leaderboard** (frontend-design first). Full leaderboard rows (not `condensed`): under the name, `text-sm` muted: `Tiebreaker 52`; once the final is complete, `Tiebreaker 52, off by 4`. Null → nothing (no "0", no placeholder).
- [ ] **Step 2: Player page** header, under the points: `Tiebreaker guess: 52 total points in the final`, after the final `52 total points in the final (actual 48)`; no guess and locked → `No tiebreaker guess`; before lock → nothing.
- [ ] **Step 3: Verify** at 375 and 1280px: `/leaderboard?year=2025` and a player page show guesses equal to `select score from score_predictions where season = 2025`; 2024 shows "off by"; with 2025 shifted to before lock (Task 3 Step 6 method, `pg_dump` and restore) no guess appears anywhere.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "feat: show each player's tiebreaker guess"`

---

### Task 10: What if (7.1, 7.5) — needs Phase 2 + UI plan

**Files:**
- Modify: `app/(dashboard)/predictions/page.tsx` (rewrite), `components/leaderboard.tsx`, `components/score-prediction-form.tsx`, `components/navigation.tsx`, `app/api/standings/route.ts`, `lib/api/{standings.ts,query-keys.ts}`, `lib/api/hooks/use-standings.ts`, `tests/route-access.test.ts`, `lib/scoring.ts` (per Task 4 Step 4)

**Interfaces:**
- Consumes: Task 3 (`useSeasonScoring`), Task 4 (all), `useViewer` (Phase 1), UI plan `PickableGameCard`, `EmptyState`.
- Produces: `Leaderboard` prop `projection?: Record<string, { move: number; outlook: ProjectedStanding["outlook"] }>`; nav item `{ label: "What if", href: "/predictions" }`; `EXPECTED.standings` = `{ GET: "withPublic" }`.

- [ ] **Step 1: Page** (frontend-design and dataviz first). State is the URL: `decodeScenario(searchParams, data)`; every change `router.replace` with `encodeScenario` and the year, `scroll: false`. Tapping a team sets it; tapping the chosen team clears it. After each change run `pruneScenario`; if it removed anything, a `role="status"` line: `Removed Texas from the Semifinal: it no longer plays there.` (one sentence per removal; round name from `getRound`, "Bowl" games by name). "Clear all" resets.
- [ ] **Step 2: Games.** Pending games only, in two headed groups: `Bowls` (by date) and `Playoff` (by slot, with round headings). Playoff cards show `scenarioMatchups` teams; a side still unknown is the UI plan's inert TBD row with `Pick the earlier game first`. The championship card, once both teams are known, shows `ScorePredictionForm` labelled `Final score (for the tiebreaker)`, feeding `finalScore`. Above the games: `This is only a what-if. Nothing here changes anyone's picks.`
- [ ] **Step 3: Projected standings.** `projectStandings(data, scenario)` into `Leaderboard` with `standingsOverride` and `projection`. A row's move: arrow icon plus `Up 2` / `Down 1` (none at 0); outlook badge `Clinched 1st` or `Can't win` (icon and word). Phone: the board comes first, showing the top 5, the viewer's own row if not among them, and a `Show everyone` button; then the games. From `lg`: games left, board right and sticky. Before lock: Phase 5's `<PicksHidden window={picksWindow(year, data.games, now)} />` (its countdown is `<LockCountdown>`); no season data: `No games left to play this season.` when nothing is pending.
- [ ] **Step 4: Remove the server round trip.** Delete `POST /api/standings` (by now it uses Phase 3's `parseSeasonParam` and returns Phase 5's 409 before lock: delete it anyway), `getHypotheticalStandings`, `useHypotheticalStandings`, `queryKeys.standings.hypothetical`, and `computeStandings`'s `hypothetical` option per Task 4 Step 4; update `EXPECTED`. Un-hide the nav item as `What if` (icon `TrendingUpDown`) after Trends.
- [ ] **Step 5: Verify** at 320, 375, 1280px, `/predictions?year=2025`: pick semifinal winners → the championship card shows those two teams at once with no network request (DevTools); pick a champion, then change a semifinal → the champion is removed with the message; enter a final score → tiebreaker points move the board; moves and badges match a hand check of two players; reload and Back keep the scenario; the copied URL opens the same scenario in a new tab. `?year=2024` → `No games left to play this season.` `npm test && npm run typecheck && npm run build` → pass.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: instant what-if with future playoff games"`

---

### Task 11: Compare (7.6) — needs Phase 2 + UI plan

**Files:**
- Create: `app/(dashboard)/compare/page.tsx`, `components/compare-table.tsx`, `components/pass-summary.tsx`
- Modify: `components/navigation.tsx`, `app/(dashboard)/leaderboard/[userId]/page.tsx`

**Interfaces:**
- Consumes: Task 3, Task 4 (`encodeScenario`), Task 5 (all), `useViewer`, UI plan `MultiSelect` (`max`), `SeasonLink`, `TeamLogo`.
- Produces: route `/compare?year=&me=<id>&vs=<id>,<id>`; nav item `Compare` (icon `Users`).

- [ ] **Step 1: Choosing players** (frontend-design first). `me` defaults to the viewer's player (`useViewer()?.playerId`) when they played this season; else a `Select` labelled `Compare as`. `vs`: `MultiSelect` labelled `Compare with (up to 3)`, `max={3}`, never listing `me`; default the player one place above `me` (below, if `me` is first). Both live in the URL (`router.replace`).
- [ ] **Step 2: Summary per opponent** (`PassSummary`), one card each, from `passPlan`:
  - `ahead`: `You lead Amy by 3.` then, from `passPlan(data, them, me)`: `Amy can still pass you.` or `Amy can't catch you.`
  - `can-pass` / `can-tie`: `Amy leads you by 6. You can still pass her.` (`tie` for can-tie), then `You need:` and the list `Texas to win the Semifinal (3 pts)`; with `needsTiebreak`, last item `a closer tiebreaker guess than Amy's`. Button `Try it in What if` → `SeasonLink` to `/predictions` with `encodeScenario(plan.scenario)`.
  - `out-of-reach`: `Amy is out of reach. Even if every game goes your way, you finish {gap − bestSwing} behind.`
  - Secondary (9.2 More): `Most you can gain on Amy: 7 pts`.
  Use the player's name, not pronouns (`Amy leads you by 6. You can still pass Amy.`).
- [ ] **Step 3: Table** (`CompareTable`): `compareRows`; first column the game (`CFP Semifinal` / bowl name, one line, and `3 pts`), then one column per player (name in the header, truncated): logo plus abbreviation, or `No pick`. Rows whose picks differ get the muted surface and the word `Different` under the game name. Finished rows: check or X icon with `sr-only` "won"/"lost" beside each pick. Headers `Still to play` and `Finished` split the two groups. The table scrolls sideways inside its own box with the game column sticky; page width never grows.
- [ ] **Step 4: Entry points.** Nav item after What if; on a player page, `Compare with me` (signed-in viewer viewing someone else) → `/compare?me=<viewer>&vs=<them>`. Before lock: `Picks are hidden until they lock in …` (as Task 10).
- [ ] **Step 5: Verify** at 320, 375, 1280px, `?year=2025`: pick a player with a 2025 rival → summary sentence matches a hand check (SQL of their pending picks); `Try it in What if` opens with those outcomes set and the projected board shows the pass; 2024 → every opponent `ahead` or `out-of-reach`, no `needed`; a player with no picks on some games shows `No pick`; keyboard through selects and table.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: compare players and what it takes to pass them"`

---

### Task 12: Picks analysis (7.7) — needs Phase 2 + UI plan

**Files:**
- Create: `app/(dashboard)/analysis/page.tsx`, `components/pick-split.tsx`
- Modify: `components/game-card/game-card.tsx`, `components/games-list.tsx`, `app/(dashboard)/games/[gameId]/page.tsx`, `components/navigation.tsx`

**Interfaces:**
- Consumes: Task 3, Task 6 (all).
- Produces: `<PickSplit split={ReturnType<typeof cardSplit>} home={Team} away={Team} />`; `GameCardProps.split?` rendering it; nav item `Picks analysis` (icon `PieChart`).

- [ ] **Step 1: Split bar** (frontend-design and dataviz first). One bar, 8px tall, rounded ends, segments in each team's `primaryColor` separated by a 2px surface gap, "other" in the muted token; under it, in ink: `MIA 62% (21)` left and `OSU 38% (13)` right, `Other 1` only when non-zero. `aria-label="21 of 34 picked Miami, 13 picked Ohio State"`. No bar when `pickers === 0`. Secondary detail (9.2 More).
- [ ] **Step 2: Where it shows.** On `GameCard` under the teams for `/games` (summaries from `useSeasonScoring`) and in the `/games/[gameId]` header; not on player pages or the strip (space). Hidden before lock with the rest.
- [ ] **Step 3: Page** `/analysis`: three sections from `pickHighlights`, each a short list of the UI plan's info cards with one sentence: `Almost everyone agrees` (`31 of 34 picked Ohio State`), `Against the crowd` (`Only Amy and Bob picked Navy`; names link to their pages), `Biggest upsets` (`Only 3 of 34 picked Wake Forest, and they won`). Empty section → its sentence `Nothing here yet.` Then `Every game` (secondary, 9.2 More): all games with split bars, pending first. Before lock: the hidden message. Seam for odds (out of scope): nothing beyond `GameSummary` being per game.
- [ ] **Step 4: Verify** at 320, 375, 1280px with 2024 and 2025: counts on `/games/<id>` equal `select winning_team_id, count(*) from picks where game_id = … group by 1`; the Duke's Mayo Bowl is in no highlight; a semifinal shows `Other` when picks name a third team; bars readable in grayscale through the labels.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: picks analysis and pick shares on game cards"`

---

### Task 13: Phone, access and always-on pass — needs Tasks 7–12

**Files:**
- Modify: any file from Tasks 7–12 that fails a check

- [ ] **Step 1: Audit** `/`, `/leaderboard/<id>`, `/predictions`, `/compare`, `/analysis`, `/games` at 320, 375 and 1280px, `?year=2025` and `2026`, and at 200% zoom on 1280: screenshot; `document.documentElement.scrollWidth <= innerWidth`; every `a, button, [role=combobox]` below `sm` at least 44px; every button has words; nothing needs hover. Run the `web-design-guidelines` skill on the changed files and fix what it reports, unless it would reverse a UI-plan Design decision (say which in the commit body).
- [ ] **Step 2: Hidden until lock, end to end** (`pg_dump`, shift 2025 to before lock as in Task 3 Step 6): `/api/scoring`, `/api/standings`, `/compare`, `/analysis`, `/predictions`, `/games/<id>`, a player page: no other player's pick, share or guess; the countdown reads `Picks lock in …`. Restore.
- [ ] **Step 3: If 9.2 has landed**, switch "Bigger text and buttons" on: split bars, max swing and "Every game" fold behind More; pages stay one column.
- [ ] **Step 4: Verify** `npm test && npm run typecheck && npm run build` → pass; `git grep -n "hypothetical"` → none, or only what Task 4 Step 4 kept on purpose.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "fix: phone and access pass over picks UX and analytics"`

---

## Deliberate choices

- **7.7 has no `GET /api/picks/summary`.** Shares are computed in the browser from `/api/scoring`, which is already cached and already hidden until lock; one source avoids a second visibility rule. A summary endpoint can come back with odds.
- **4.6 uses CSS scroll snap, not the shadcn carousel:** no new dependency, native momentum and keyboard scrolling, and buttons cover the 9.2 "no gesture-only" rule.
- **7.2 does not need 5.3:** points follow the picked winner only, so reachability of the winner from real results (`possibleEntrants`) is the whole rule.
- **What if lives at `/predictions`** (existing links keep working); its nav label is "What if".

## Cross-phase notes

- **Phase 2 (consumed):** `resolveMatchups`, `getSlotPointValue`, `getRound`, `getSeasonConfig`, `games.cfpSlot/pointValue`, placeholder slot rows, `rankByPoints`, `seasonTag`, `parseYear`, `useYearHref`, `getSeasonStandings` (its `maxPoints` becomes reach-aware through `loadSeasonScoringData` with no change on its side).
- **UI plan (consumed, then modified):** `lib/pick-state.ts` (third parameter becomes `ReachContext`; the UI plan's tests are updated in Task 7), `GameCard` (`pick.opponentOut`, `split`), dead styling only in its `data-[pick-state=dead]` block, `navigation.tsx` `navItems` (three items added), `EmptyState`, `MultiSelect max`, `SeasonLink`.
- **Phase 3:** 3.2's sync calls `revalidateTag(seasonTag(season))`, which also refreshes `/api/scoring`. 3.3's "how the live result would move the leaderboard" stays on `computeStandings`'s `hypothetical` option (Task 4 Step 4 keeps it); porting it to `projectStandings` is optional later. **Strips (decided across plans):** Phase 3 merges first with its live `ScoreboardStrip` under the header on every page; this plan's `GamesStrip` is home only, carries the live scores there and hides the live strip on `/` (Task 8 Step 6). `useSeasonScoring` refreshes through Phase 3's `invalidateSeasonResults` when a game finishes (Task 3 Step 3).
- **Phase 5:** the bracket view's "dead" overlay uses `pickReach`/`canWinSlot` from `lib/reach.ts`, so a pick is out on the bracket exactly when it is crossed out on the card.
- **Phase 6 and 9.4:** the lock rule is shared. This plan's Part A creates `lib/pick-lock.ts` (`getLockAt`, `isLocked`, `hideUntilLock`); Phase 5 adds `picksWindow`, `canSeePicks`, `formatCountdown` and does the `GET /api/picks` hiding on the same `isLocked`; Phase 6 imports both. 9.4's "later pick that no longer fits is cleared with a plain message" is `pruneWinners` from `lib/reach.ts`; reuse it rather than writing a second one. Phase 6 collects the tiebreaker (7.3); this plan only shows it. Phase 5's `<LockCountdown>` and `<PicksHidden>` are the only countdown and hidden-picks notice (Tasks 10, 11, 13).
- **Phase 9:** 9.1 tokens are used where they exist; 9.2's always-on rules are in Global Constraints and its More fold wraps the secondary detail listed there; 9.5's mock season supplies the in-progress state for Task 8 and the audit.
- **Files shared with other plans:** `lib/scoring.ts`, `lib/types.ts`, `db/utils/load-season.ts`, `lib/api/query-keys.ts`, `tests/route-access.test.ts`, `app/api/standings/route.ts`, `components/leaderboard.tsx`, `components/navigation.tsx`, `components/game-card/*`, `lib/pick-state.ts`, `app/(dashboard)/page.tsx`, `app/(dashboard)/leaderboard/[userId]/page.tsx`, `app/(dashboard)/games/[gameId]/page.tsx`, `components/games-list.tsx`.

## Open questions for the owner

1. **Cross out a pick only when the picked team can no longer win that game, or also when the team you picked it to beat is out?** Points follow the winner alone, so a pick whose opponent is gone can still score. Recommended and assumed: cross out only when the picked team is out ("Out, 3 pts lost"); when only the opponent is out, keep the pick alive with "Ohio State is out. Your pick can still win."
2. **Games strip: top of the home page only, replacing "Today's games"?** Recommended and assumed: yes, home only; other pages keep their own lists.
3. ~~Who builds the strip, 4.6 or 3.3?~~ Decided across plans (execution schedule): Phase 3's live strip on every page, this plan's games strip on home with the live scores, the live strip hidden on home.
4. **Names in the menu: "What if", "Compare", "Picks analysis", all visible to everyone?** Recommended and assumed: yes, since results are public; "What if" is the old hidden Predictions page.
5. **"Clinched" and "Can't win" are about first place only.** If the pool pays more places, say which and the badges can follow. Assumed: first place only.
6. **Compare up to 3 other players at once** (what fits on a phone). Assumed: 3.
