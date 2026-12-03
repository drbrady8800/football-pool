# Phase 5 — Bracket Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the 12-team playoff as a bracket, with real results and any player's picks laid over it, built on one pure "player's bracket" module that Phase 6's pick form reuses; and make every route that returns picks hide other players' picks until picks lock.

**Architecture:** `lib/user-bracket.ts` holds the player-bracket rules (prune, one-tap apply, tree order, messages) on top of Phase 2's `lib/cfp.ts` and the shared `pruneWinners` (`lib/reach.ts`). `lib/pick-lock.ts` (created by the Phase 4/7 plan's Part A, which merges first; this plan adds to it) decides open/locked and who may see whose picks; `db/utils/pick-lock.ts` loads it; every picks-returning route calls it. `GET /api/bracket` turns the season config plus game rows into a `SeasonBracket` keyed by team id, which the `/bracket` page and Phase 6 both read.

**Tech Stack:** Node 26, Next.js 16.4, React 19.3, TypeScript 7, Tailwind 4, Drizzle 0.45 on `pg`, TanStack Query 5, Clerk, `node:test` via `tsx`. No new dependencies.

**Spec:** `docs/v2-plan.md` — Phase 5 (5.1, 5.2, 5.3 and its owner note), Phase 6's lock and visibility items, 9.2 (always-on rules), 9.4 (the rules this module implements for Phase 6), 9.5 (local data), "Owner decisions". Builds on `docs/superpowers/plans/2026-11-29-phase-2-data-model.md` (Interfaces of Tasks 1, 2, 4, 9, "Found while planning") and `docs/superpowers/plans/2026-11-29-independent-ui.md` (game card, tokens, `SeasonLink`, toggle group). Phase 6 continues in `docs/superpowers/plans/2026-12-02-phase-6-site-picks.md`.

**Why hiding picks lands here, not in Phase 6:** the bracket view shows other players' brackets, so it must not ship before the server hides them. Phase 6 consumes Task 2 unchanged.

## Global Constraints

- **The 4/7 plan's Part A and Phase 3 merge before this plan** (`2026-12-02-v2-execution-schedule.md`). One lock rule: `lib/pick-lock.ts` with the 4/7 names `getLockAt(games)` and `isLocked(games, now)`, created by 4/7 Part A; add this plan's functions to it, never a second file (if it is somehow missing, create exactly the 4/7 signatures). One pruning rule: `pruneWinners` in `lib/reach.ts` (4/7 Part A); if it does not exist, Task 1 creates `lib/reach.ts` with only `pruneWinners` (4/7 signature and its two tests) and 4/7 extends that file. Routes parse `?year=` with Phase 3's `parseSeasonParam` if it has landed, else Phase 2's `parseYear`.
- **Runs after** Phase 2, the independent UI plan and 9.5 (mock season) are merged to `main`; 9.1 tokens too if that plan has landed. If `lib/cfp.ts`, `games.cfpSlot`, `components/game-card/game-card.tsx` or `npm run db:seed-mock` is missing, stop and report; do not rebuild them.
- **Worktree and its own database.** From the repo root: `git worktree add .worktrees/v2-phase-5 -b v2-phase-5 main`, `npm ci`. Database `fp_phase5` in the existing `football-pool-postgres` container (port 5433): `docker exec football-pool-postgres createdb -U admin fp_phase5`, then copy the shared dev data in read-only: `docker exec football-pool-postgres sh -c 'pg_dump -U admin verceldb | psql -q -U admin fp_phase5'`. Copy `.env.local` from the repo root and point it at the new DB without printing it: `sed -i '' 's#localhost:5433/verceldb#localhost:5433/fp_phase5#' .env.local && grep -c 'localhost:5433/fp_phase5' .env.local` → `1`. Then `npm run db:migrate && npm run db:seed-mock`. Never touch `verceldb` again, never print or commit `.env.local`.
- **Any step that writes to the DB takes a dump first:** `mkdir -p .baseline && docker exec football-pool-postgres pg_dump -U admin fp_phase5 > .baseline/<step>.sql`, and restores it after verifying (`psql … -c 'drop schema public cascade; create schema public' && psql … < .baseline/<step>.sql`). `.baseline/` is gitignored.
- **Local test data (9.5 plan, `2026-12-02-phase-9-mock-season.md`):** `$MOCK` = `2099` (`MOCK_SEASON`, shown as `seasonLabel(2099)` = "Test season", listed in the year selector only against a local DB); 2024 and 2025 are real and closed. `npm run db:seed-mock` = **locked** and partly played; `npm run db:seed-mock -- --open` = **open** (first kickoff in 2 days, quarterfinals know only the bye team). Players: `Mock No Picks`, `Mock Some Picks` (bowls only) and four with every pick and a tiebreaker. A re-seed writes to the DB (dump first), resets 2099's picks including site picks, and keeps claims. For a lock you can watch, after `--open` (dump first):

  ```sql
  update games set game_date = game_date - ((select min(game_date) from games where season = 2099)
    - ((now() at time zone 'utc') + interval '2 minutes')) where season = 2099;
  ```

  This is the "2-minute lock" below.
- "Others' picks hidden until lock" for everyone (owner, 2026-12-02), enforced on the server in every route that returns picks, never only in the UI. "Pick lock: every pick locks before the first bowl kicks off" (owner decision): lock time = the earliest `gameDate` of the season's games, placeholders included; compared in JS against `new Date()`, never with SQL `now()` against `game_date` (it has no time zone).
- **9.2 always-on rules, every UI step:** WCAG AA contrast; plain words on every button and label; no hover-only or gesture-only action (a swipe always has a button that does the same); plain-language errors that say what to do next; the deadline as a countdown, no date or time ("Picks lock in 3 days 4 hours"); works at 200% browser zoom. If the 9.1/9.2 plan (`2026-12-02-phase-9-design-and-easy-mode.md`) has landed: its `easy:` variant puts every new layout in one column (and the bracket in its round view), `tap-target`/`gap-tap` size the round buttons, and its `EmptyState`/`ErrorState`/`SignInPrompt` replace the plain sentences below for empty, error and signed-out states. It builds no second countdown or hidden-picks notice: `<LockCountdown>` and `<PicksHidden>` are this plan's.
- **Frontend (owner):** implementers of Tasks 2 and 4 invoke the `frontend-design` skill (Skill tool) before writing UI code. The "Design" section pins the decisions; use the skill to execute and critique from screenshots, not to pick another direction. Mobile-first: verify with the playwright-cli skill at 320, 375 and 1280px, no horizontal page scroll. Use the UI plan's tokens (`ink`, `chalk`, `goldenrod`, `turf`, `miss`, `drained`, `font-display`) or 9.1's if they replaced them; no new hex values. Goldenrod stays reserved for the stake chip and the active-nav edge.
- Phase 1/2 rules that bind: every handler `export const METHOD = withX(...)` and listed in `tests/route-access.test.ts`; reads are `withPublic`; users are queried with `columns`; `email`, `isAdmin`, `clerkUserId` never reach a non-admin; year handling through Phase 2 Task 11's `parseYear`/`useYearHref`/`SeasonLink`; pure modules (`lib/*.ts` here) use `import type` from `db/` and never `server-only` or `process.env`.
- `lib/cfp.ts` treats team strings as opaque: config names in config, team **ids** everywhere after `toIdBracket`. Never compare a team name with an id.
- Copy: sentence case, plain verbs, no middle dots, no `→` after link text. 2 spaces, no trailing commas; do not run `npm run prettier`. Every task ends with `npm test && npm run typecheck` passing and a commit; Tasks 2, 4 and 5 also `npm run build`.

## Review Focus

1. **The lock instant.** A request at exactly the first kickoff, or a page left open across it, must see "locked": others' picks appear only from then on, never a moment before. → Task 2 (boundary test `now == locksAt`).
2. **The earliest game is a placeholder or moves.** A CFP slot whose config kickoff is earlier than every bowl, or a kickoff that CFBD moves earlier, moves the lock with it. → Task 2 (test: lock from a placeholder's kickoff).
3. **Filters that bypass the hiding.** Before lock, `?gameId=`, `?userId=<someone else>`, no filter, signed out, unlinked, an admin, and the hypothetical standings `POST` all return only the viewer's own picks or nothing about others. → Task 2 (tests for `canSeePicks`, static route scan, curl checks).
4. **A pick whose team is not in the game actually played** (normal in a bracket: 80 such finished picks locally). The overlay still says who the player picked and marks it lost or out, never shows the actual team as theirs. → Task 4.
5. **Season without a bracket yet, or with slot rows missing** (2026 until Ingest Games runs after Dec 6). `/bracket` and `GET /api/bracket` say what happens next; nothing crashes or shows "undefined". → Tasks 3 and 4.

## File Structure

| File | Responsibility |
|---|---|
| `lib/user-bracket.ts` (new) | Pure player-bracket rules: id bracket, prune, one-tap apply, loser, tree order, round labels, cleared message |
| `scripts/check-bracket-picks.ts` (new) | Read-only 5.1 check: every stored CFP pick fits the player's own bracket and has the right loser |
| `lib/reach.ts` (new unless 4/7 landed) | `pruneWinners` only (4/7 owns the rest of the file) |
| `lib/pick-lock.ts` (new unless 4/7 landed) | Pure: lock time, open/locked, who sees whose picks, countdown text |
| `db/utils/pick-lock.ts` (new) | Load a season's window |
| `lib/season-bracket.ts` (new) | Pure: config + game rows + teams → `SeasonBracket` |
| `db/utils/season-bracket.ts`, `app/api/bracket/route.ts`, `lib/api/bracket.ts`, `lib/api/hooks/use-bracket.ts` (new) | Load and serve it |
| `components/lock-countdown.tsx`, `components/picks-hidden.tsx` (new) | Countdown text; "hidden until lock" notice |
| `components/bracket/{bracket-view,bracket-tree,bracket-rounds,champion-band}.tsx`, `app/(dashboard)/bracket/page.tsx` (new) | The bracket page |
| `components/game-card/{game-card,team-row}.tsx` (modify, UI plan's) | `matchup` override with predicted and placeholder rows |

---

### Task 1: The player's bracket (5.3) and the losing-team check (5.1)

**Files:**
- Create: `lib/user-bracket.ts`, `tests/user-bracket.test.ts`, `scripts/check-bracket-picks.ts`; `lib/reach.ts` + `tests/reach.test.ts` with only `pruneWinners(bracket, winners): { winners; dropped: number[] }` and the 4/7 plan's two `pruneWinners` assertions, unless `lib/reach.ts` already exists
- Modify: `package.json` (script `"db:check-brackets": "node --env-file=.env.local --conditions=react-server --import tsx scripts/check-bracket-picks.ts"`)

**Interfaces:**
- Consumes: `CfpSlot`, `CfpRound`, `BracketSlot`, `CHAMPIONSHIP_SLOT`, `getRound`, `resolveMatchups` from `@/lib/cfp`; `pruneWinners` from `@/lib/reach` (created here if absent); `getSeasonConfig`, `seasonConfigs` from `@/config/seasons`.
- Produces from `@/lib/user-bracket`:

```ts
type SlotWinners = Partial<Record<CfpSlot, string>>;          // slot -> picked team (name or id, consistently)
type ClearedPick = { slot: CfpSlot; team: string; because: CfpSlot };
toIdBracket(bracket: BracketSlot[], idByName: ReadonlyMap<string, string>): BracketSlot[] // throws Error naming the first missing team
pruneBracket(bracket: BracketSlot[], winners: SlotWinners): { winners: SlotWinners; removed: { slot: CfpSlot; team: string }[] }
applyBracketPick(bracket: BracketSlot[], winners: SlotWinners, slot: CfpSlot, team: string):
  { ok: true; winners: SlotWinners; cleared: ClearedPick[] } | { ok: false; code: "not_ready" | "not_playing" }
pickedLoser(bracket: BracketSlot[], winners: SlotWinners, slot: CfpSlot): string | null   // other team of the slot's matchup
nextSlot(bracket: BracketSlot[], slot: CfpSlot): CfpSlot | null                             // the game this slot's winner plays in
bracketTreeColumns(bracket: BracketSlot[]): [CfpSlot[], CfpSlot[], CfpSlot[], CfpSlot[]]   // first round, QF, SF, final, in tree order
roundLabel(round: CfpRound): string     // "First Round" | "Quarterfinal" | "Semifinal" | "Championship"
roundHeading(round: CfpRound): string   // "First round" | "Quarterfinals" | "Semifinals" | "Championship"
clearedPickMessage(cleared: ClearedPick, teamName: string): string
```

- Rules: `pruneBracket` = `pruneWinners` (a winner must be one of its slot's resolved teams) followed by the stricter **complete-matchup** rule, both walking slots 1→11 until nothing changes: a winner is kept only if both teams of its slot are known. So every kept pick has a known loser, which `picks.losingTeamId` (NOT NULL) needs; `pruneWinners` alone stays lenient for 7.1's scenarios. `applyBracketPick` refuses `not_ready` when either team of the slot's matchup is unknown, `not_playing` when `team` is not one of them; otherwise sets it, prunes, and reports each removed later pick with `because: slot`. Re-applying the winner a slot already has changes nothing and clears nothing.

- [ ] **Step 1: Set up the worktree and its database** exactly as in Global Constraints. Then `npm test` → pass (baseline).
- [ ] **Step 2: Write the failing tests** in `tests/user-bracket.test.ts`, on the 2025 config (names as opaque strings):

```ts
const b = getSeasonConfig(2025)!.bracket!;
const full = { 1: "Alabama", 2: "Miami", 3: "Ole Miss", 4: "Oregon", 5: "Miami", 6: "Oregon", 7: "Indiana",
  8: "Ole Miss", 9: "Miami", 10: "Indiana", 11: "Indiana" } as const;

test("one tap fills the next round", () => {
  const r = ub.applyBracketPick(b, {}, 2, "Miami");
  assert.ok(r.ok);
  assert.deepEqual(resolveMatchups(b, r.winners)[5], ["Ohio State", "Miami"]);
  assert.equal(ub.nextSlot(b, 2), 5);
  assert.equal(ub.nextSlot(b, 11), null);
});
test("a later pick that no longer fits is cleared and named, never silently", () => {
  const r = ub.applyBracketPick(b, full, 2, "Texas A&M");
  assert.ok(r.ok);
  assert.deepEqual(r.cleared, [{ slot: 5, team: "Miami", because: 2 }, { slot: 9, team: "Miami", because: 2 },
    { slot: 11, team: "Indiana", because: 2 }]);              // its opponent is no longer known
  assert.equal(r.winners[10], "Indiana");                     // not fed by slot 2's line
  assert.equal(ub.clearedPickMessage(r.cleared[0], "Miami"),
    "Your Quarterfinal pick Miami was removed because you changed your First Round pick.");
});
test("a later pick that still fits stays; its loser follows the new matchup", () => {
  const w = { 2: "Miami", 5: "Ohio State" };
  const r = ub.applyBracketPick(b, w, 2, "Texas A&M");
  assert.ok(r.ok);
  assert.deepEqual([r.cleared, r.winners[5], ub.pickedLoser(b, r.winners, 5)], [[], "Ohio State", "Texas A&M"]);
});
test("refusals", () => {
  assert.deepEqual(ub.applyBracketPick(b, {}, 5, "Ohio State"), { ok: false, code: "not_ready" });   // slot 2 unpicked
  assert.deepEqual(ub.applyBracketPick(b, { 2: "Miami" }, 5, "Georgia"), { ok: false, code: "not_playing" });
});
test("same pick twice changes nothing", () => {
  const r = ub.applyBracketPick(b, full, 2, "Miami");
  assert.ok(r.ok);
  assert.deepEqual([r.winners, r.cleared], [full, []]);
});
test("prune keeps a consistent bracket and drops the rest in slot order", () => {
  assert.deepEqual(ub.pruneBracket(b, full).removed, []);
  assert.deepEqual(ub.pruneBracket(b, { 5: "Miami", 9: "Miami" }).removed, [{ slot: 5, team: "Miami" }, { slot: 9, team: "Miami" }]);
});
test("ids work the same as names", () => {
  const ids = new Map(getSeasonConfig(2025)!.teams.map((t) => [t, `id:${t}`]));
  const r = ub.applyBracketPick(ub.toIdBracket(b, ids), {}, 2, "id:Miami");
  assert.ok(r.ok);
  assert.throws(() => ub.toIdBracket(b, new Map()), /Oklahoma/);
});
test("tree order pairs each game with the ones that feed it", () => {
  assert.deepEqual(ub.bracketTreeColumns(b), [[2, 3, 4, 1], [5, 8, 6, 7], [9, 10], [11]]);
});
test("round words", () => {
  assert.deepEqual(["first", "quarterfinal", "semifinal", "championship"].map((r) => ub.roundHeading(r as CfpRound)),
    ["First round", "Quarterfinals", "Semifinals", "Championship"]);
});
```

  (`bracketTreeColumns` for 2025: QF column follows SF 9 = winners of 5, 8 and SF 10 = 6, 7; first round follows each QF's `winnerOf`: 5←2, 8←3, 6←4, 7←1. Verify against `config/seasons/2025.ts` before asserting.)
- [ ] **Step 3: Run** `npm test` → FAIL, cannot find `@/lib/user-bracket`.
- [ ] **Step 4: Implement `lib/user-bracket.ts`.** Pure, imports `@/lib/cfp` only. `clearedPickMessage` text: `Your {roundLabel(getRound(slot))} pick {teamName} was removed because you changed your {roundLabel(getRound(because))} pick.` (spec 9.4, with a full stop).
- [ ] **Step 5: Run** `npm test` → PASS.
- [ ] **Step 6: The 5.1 check script** `scripts/check-bracket-picks.ts` (read-only). For every season with a config bracket: load teams, the season's games with `cfpSlot`, and all picks. Per player: build `SlotWinners` (ids) from picks on slot games, `pruneBracket` on `toIdBracket(...)`; every `removed` is a problem (`{season} {player}: slot {n} pick {team} does not fit their bracket`); every kept CFP pick's `losingTeamId` must equal `pickedLoser(...)`; every bowl pick's loser is the game's other team and differs from its winner; no `losingTeamId` is null. Print `Season {s}: {players} players, {picks} picks, OK` or the problems; `process.exit(problems ? 1 : 0)`.
- [ ] **Step 7: Verify 5.1.** `npm run db:check-brackets` → `OK` for 2024, 2025 and `$MOCK`. A problem in 2024/2025 is a finding to report, not to fix (final points change only by owner decision). A problem in `$MOCK` is a 9.5 seed bug: report it and fix the seed only if 9.5's plan allows.
- [ ] **Step 8: Commit** — `git add -A && git commit -m "feat: player bracket rules and losing-team check"`

---

### Task 2: Picks open and lock; others' picks hidden until lock

**REQUIRED:** invoke `frontend-design` before Step 6.

**Files:**
- Create (or extend, if the 4/7 plan landed): `lib/pick-lock.ts`; create `db/utils/pick-lock.ts`, `components/lock-countdown.tsx`, `components/picks-hidden.tsx`
- Modify: `app/api/picks/route.ts` (GET), `app/api/standings/route.ts` (POST), `lib/api/picks.ts`, `lib/api/hooks/use-picks.ts`, `app/(dashboard)/leaderboard/[userId]/page.tsx`, `app/(dashboard)/games/[gameId]/page.tsx`, `app/(dashboard)/predictions/page.tsx`
- Test: `tests/pick-lock.test.ts`, `tests/picks-visibility.test.ts`

**Interfaces:**
- Produces from `@/lib/pick-lock` (pure):

```ts
getLockAt(games: { gameDate: Date | string }[]): Date | null           // 4/7 name: earliest kickoff
isLocked(games: { gameDate: Date | string }[], now: Date): boolean      // 4/7 name: lockAt !== null && now >= lockAt
type PicksWindow = { season: number; state: "none" | "open" | "locked"; locksAt: string | null }; // ISO; null iff "none"
picksWindow(season: number, games: { gameDate: Date | string }[], now: Date): PicksWindow // from getLockAt/isLocked
canSeePicks(window: PicksWindow, viewerPlayerId: string | null, ownerId: string): boolean // locked, or own picks
formatCountdown(locksAt: Date, now: Date): string
```

- Produces from `@/db/utils/pick-lock`: `loadPicksWindow(season: number, now?: Date): Promise<PicksWindow>` (one query: `min(game_date)` of the season's games through Drizzle so the Date is read as UTC).
- `GET /api/picks?year=&userId=&gameId=` → `{ picks: PickWithGameTeamUser[]; hidden: boolean; window: PicksWindow }`. Before lock, rows are filtered to the viewer's own player (none when signed out or unlinked); `hidden` is true when any row was withheld or `userId` names someone else. Status stays 200, so pages render a notice instead of an error.
- `POST /api/standings` (hypothetical, it reveals picks through point changes) → before lock `409 { error: "Scenarios open when picks lock.", code: "picks_hidden" }`.
- Client: `getPicks(options): Promise<{ picks; hidden; window }>`; `usePicks` returns that shape. `<LockCountdown window={PicksWindow} />` renders `formatCountdown(new Date(window.locksAt), now)` (nothing when `none`, `Picks are locked` when locked), re-rendering each minute (an interval effect is fine here: it syncs with the clock) and, when it reaches zero, invalidates `["picks", season]`, `["bracket", season]` and `["standings", season]`. `<PicksHidden window={PicksWindow} />`.

- [ ] **Step 1: Write the failing tests** in `tests/pick-lock.test.ts`:

```ts
const d = (s: string) => new Date(s);
const k = [{ gameDate: d("2026-12-20T17:00:00Z") }, { gameDate: "2026-12-19T23:00:00Z" }]; // second: a CFP placeholder, earliest
test("lock is the earliest kickoff, placeholders included; the instant itself is locked", () => {
  assert.deepEqual(pw.picksWindow(2026, k, d("2026-12-19T22:59:59Z")), { season: 2026, state: "open", locksAt: "2026-12-19T23:00:00.000Z" });
  assert.equal(pw.picksWindow(2026, k, d("2026-12-19T23:00:00Z")).state, "locked");
  assert.deepEqual(pw.picksWindow(2026, [], d("2026-12-01T00:00:00Z")), { season: 2026, state: "none", locksAt: null });
});
test("before lock only your own picks; after lock everyone's", () => {
  const open = pw.picksWindow(2026, k, d("2026-12-01T00:00:00Z"));
  const locked = pw.picksWindow(2026, k, d("2026-12-20T00:00:00Z"));
  assert.deepEqual([pw.canSeePicks(open, "me", "me"), pw.canSeePicks(open, "me", "you"), pw.canSeePicks(open, null, "you"),
    pw.canSeePicks(locked, null, "you")], [true, false, false, true]);
});
test("countdown words, no date or time", () => {
  const now = d("2026-12-01T00:00:00Z");
  const at = (ms: number) => pw.formatCountdown(new Date(now.getTime() + ms), now);
  const M = 60_000, H = 60 * M, D = 24 * H;
  assert.deepEqual([at(3 * D + 4 * H + 5 * M), at(D), at(5 * H + 12 * M), at(42 * M), at(M), at(30_000), at(0), at(-M)], [
    "Picks lock in 3 days 4 hours", "Picks lock in 1 day", "Picks lock in 5 hours 12 minutes", "Picks lock in 42 minutes",
    "Picks lock in 1 minute", "Picks lock in less than a minute", "Picks are locked", "Picks are locked"]);
});
```

  And `tests/picks-visibility.test.ts`, a static scan like `route-access.test.ts`: a route "reads picks" when its source, or any `@/db/utils/*` module it imports (one level), matches `/schema\/(picks|scorePredictions)|query\.(picks|scorePredictions)/`; every such route must have `loadPicksWindow`, `picksWindow(`, `isLocked(` or `hideUntilLock` (4/7's `/api/scoring`) in its source or in one of those imported modules, unless listed in `ALLOWED` with a reason string. Start `ALLOWED` with the routes that only aggregate (expected: `standings/all` "points of finished games only", `users` "who has picked, not what", `users/[userId]/history` "season totals", `admin/users/[userId]/merge` "admin, counts only"); adjust to what the scan finds, each with a reason, and say in the commit body which ones and why.
- [ ] **Step 2: Run** `npm test` → FAIL (module missing; `picks` route and `standings` POST lack the window).
- [ ] **Step 3: Implement** `lib/pick-lock.ts` (if 4/7 created it, add the new functions and keep its tests passing; `hideUntilLock` stays 4/7's to add), `db/utils/pick-lock.ts`, the `GET /api/picks` filter (`canSeePicks` per row with `getViewer()`'s player id; when not visible and `userId` is someone else, skip the query entirely) and the standings `POST` 409. Admins get no exception ("hidden until lock for everyone").
- [ ] **Step 4: Run** `npm test && npm run typecheck` → only the client call sites fail; update `lib/api/picks.ts` and `usePicks` to the new shape.
- [ ] **Step 5: Pages.** `leaderboard/[userId]` for someone else before lock: `<PicksHidden>` in place of the picks list; for yourself: your picks plus, if Phase 6 has landed, a `Change my picks` link (leave a `// Phase 6` comment otherwise). `games/[gameId]` before lock: the game's details plus `<PicksHidden>`, and your own pick if you have one. `predictions`: on `picks_hidden` show `Scenarios open when picks lock.` and `<LockCountdown>`.
- [ ] **Step 6: UI of the two components.** `LockCountdown`: one line, 16px, `tabular-nums`, ink text, a lucide `Clock` icon (`aria-hidden`), `role="timer"` with `aria-live="off"` (screen readers read it on focus, not every minute). `PicksHidden`: plain block, 4px `drained` left edge, no card shadow: first line weight 600 `Everyone's picks show up when picks lock.`, second line the countdown; when signed out, a third line link `Sign in to make your own picks` (`signInHref` of the current path). Max 65ch, left aligned.
- [ ] **Step 7: Verify** (DB: dump, `npm run db:seed-mock -- --open`, restore after). With two mock players A and B (A = `Mock No Picks` or any; B = `Mock Favorite`) (link A to a Clerk dev account by choosing it on `/welcome`; dev accounts use `name+clerk_test@example.com`, code `424242`):
  - `curl -s "localhost:3000/api/picks?year=$MOCK" | jq '.hidden, (.picks|length)'` signed out → `true`, `0`. With `&userId=<B>` and `&gameId=<any>` → same. `curl -s -XPOST "localhost:3000/api/standings?year=$MOCK" …` → 409 `picks_hidden`.
  - Signed in as A (browser DevTools `fetch`): no filter → only A's rows; `userId=<B>` → `hidden: true`, no rows.
  - Run the 2-minute lock: watch `/leaderboard/<B>?year=$MOCK` flip from the notice to B's picks without a reload when the countdown ends.
  - `?year=2025` (locked): everything as before Phase 5. 375 and 1280px screenshots of both notices; 200% zoom readable.
- [ ] **Step 8: Commit** — `git add -A && git commit -m "feat: picks lock at the first kickoff and stay hidden until then"`

---

### Task 3: Season bracket data and half-known games (5.2 data)

**Files:**
- Create: `lib/season-bracket.ts`, `db/utils/season-bracket.ts`, `app/api/bracket/route.ts`, `lib/api/bracket.ts`, `lib/api/hooks/use-bracket.ts`
- Modify: `db/types.ts`, `app/api/games/[gameId]/route.ts`, `lib/api/query-keys.ts`, `tests/route-access.test.ts`, and every consumer `npm run typecheck` flags after the `db/types.ts` change
- Test: `tests/season-bracket.test.ts`

**Interfaces:**
- Consumes: Task 1 `toIdBracket`; Task 2 `loadPicksWindow`, `PicksWindow`; `requireSeasonConfig`/`getSeasonConfig`; `getRound`.
- Produces:

```ts
// db/types.ts — truthful nullability (Phase 2 "Found while planning" → Phase 5)
type GameWithTeams = Game & { homeTeam: Team | null; awayTeam: Team | null };
// lib/season-bracket.ts (pure)
type BracketSlotView = BracketSlot & { round: CfpRound; game: GameWithTeams };   // entrants carry team ids
type SeasonBracket = { season: number; slots: BracketSlotView[]; teams: Record<string, Team> }; // slots 1..11 in order; teams = the 12 bracket teams by id
buildSeasonBracket(input: { config: SeasonConfig | null; games: GameWithTeams[]; teams: Team[] }):
  { bracket: SeasonBracket; reason: null } | { bracket: null; reason: "no_bracket" | "not_set_up" }
// GET /api/bracket?year= (withPublic) -> { bracket: SeasonBracket | null; reason: "no_bracket" | "not_set_up" | null; window: PicksWindow }
// lib/api: getBracket(year); hooks: useSeasonBracket(season); queryKeys.bracket(season) -> ["bracket", season]
```

- `no_bracket`: no config or `bracket: null`. `not_set_up`: a slot has no game row, or a config team has no `teams` row (Ingest Games / Update Teams not run yet). The route maps neither to an error: 200 with `bracket: null`. A year that fails `parseYear` → 400 like the other routes. `invalidateSeason` and Phase 3's `invalidateSeasonResults` also invalidate `["bracket", season]`.

- [ ] **Step 1: Failing tests** in `tests/season-bracket.test.ts` with the 2025 config, a `teams` list built from `config.teams` (id = `t:<name>`), and 11 slot rows (only slots 1–4 and the bye team of 5–8 have teams): built → 11 slots in order; slot 5's first entrant is `{ team: "t:Ohio State" }` and second `{ winnerOf: 2 }`; `slots[4].game.id` is the slot-5 row; `Object.keys(teams).length === 12`; drop the slot-9 row → `not_set_up`; drop one team row → `not_set_up`; `config.bracket = null` → `no_bracket`; `config = null` → `no_bracket`. Add `"bracket": { GET: "withPublic" }` to `EXPECTED`.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** the builder, loader (one query for the season's games with teams, one for teams by config name) and route. Change `GameWithTeams`; run `npm run typecheck` and fix each flagged consumer so a missing team renders the UI plan card's placeholder row (`To be decided`) instead of `genericTeam`; `GET /api/games/[gameId]` returns `null` teams as they are. Remove `genericTeam` if nothing uses it any more.
- [ ] **Step 4: Run** `npm test && npm run typecheck` → PASS.
- [ ] **Step 5: Verify.** `curl -s "localhost:3000/api/bracket?year=2025" | jq '.reason, (.bracket.slots|length), .window.state'` → `null`, `11`, `"locked"`. `year=$MOCK` → 11 slots. `year=2026` → `bracket: null`, `reason: "no_bracket"`. `year=abc` → 400. `/games/<slot 9 id>?year=$MOCK` (unknown teams) renders, no console error.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: season bracket endpoint; games may have unknown teams"`

---

### Task 4: The bracket page (5.2)

**REQUIRED:** invoke `frontend-design` before writing code; the Design below is final.

**Files:**
- Create: `app/(dashboard)/bracket/page.tsx`, `components/bracket/{bracket-view,bracket-tree,bracket-rounds,champion-band}.tsx`
- Modify: `components/game-card/game-card.tsx`, `components/game-card/team-row.tsx`, `components/navigation.tsx` (`navItems`: `Bracket` after `Games`)

**Interfaces:**
- Consumes: Task 1 `bracketTreeColumns`, `roundHeading`, `pickedLoser`; Task 2 `usePicks`, `<PicksHidden>`, `<LockCountdown>`; Task 3 `useSeasonBracket`, `SeasonBracket`; UI plan `GameCard`, `getPickState`, `getEliminatedTeamIds`, `ToggleGroup`, `readableInk`, `SeasonLink`; `useUsers(year)` (Phase 2 Task 6), `useViewer()`.
- Produces (Phase 6 and 7.1 reuse it):

```ts
type MatchupSide = { team: Team; predicted?: boolean } | { placeholder: string };
// GameCardProps gains:
matchup?: [MatchupSide, MatchupSide];   // replaces the game's own teams in the rows
// a placeholder side renders a drained, non-selectable row with its text; a predicted side a dashed team-colour edge
playerBracket(bracket: SeasonBracket, picks: { gameId: string; winningTeamId: string }[]): SlotWinners  // in lib/season-bracket.ts
placeholderLabel(bracket: SeasonBracket, slot: CfpSlot, side: 0 | 1): string  // "Winner of Oklahoma vs Alabama" when both known, else "Winner of First Round game 2"
```

**Design:**
- **The one bold move: the champion band.** When a player is shown and they picked a champion, a full-width band above the bracket filled with that team's `primaryColor`, text `readableInk`: `{Player}'s champion` (16px) over the team name in `font-display` 36px, logo at the right. After the title game is final with nobody selected: `Champion` and the real winner. Otherwise no band. Nothing else on the page uses team color as a block.
- Top: page title `Bracket` (`font-display`), then a labelled select `Show picks of` with `Results only` first, then the season's players (default: you if you are a player, else `Results only`). URL `?player=<id>` keeps the choice (through `useYearHref`).
- **Phones and easy mode** (`< lg`, or `data-easy`): `ToggleGroup` with `First round`, `Quarterfinals`, `Semifinals`, `Championship` (2×2 grid of 44px buttons below 400px, one row above). Default round: the first with an unfinished game, else `Championship`. Below it, that round's games in one column of full-width cards in tree order, then `Previous round` / `Next round` buttons (plain words). Swiping the games area also changes round (pointer events, horizontal intent > 40px); it is an extra, the buttons always work.
- **Desktop** (`lg+`, not easy mode): four columns from `bracketTreeColumns`, headed by `roundHeading`; each later card vertically centred between the two that feed it (CSS grid rows: first round and QF share rows, SF spans two, final spans four); 2px `border`-colour connector lines from each card to the next. Bye teams appear in their QF card only.
- **What each card shows:** actual teams where known; where an actual team is unknown and a player is shown, that player's predicted team as a `predicted` side (dashed 2px left edge in team colour, sr-only `their pick to get here`); else a placeholder side with `placeholderLabel`. With a player shown: their pick as the card's `pick` (UI plan state: alive, dead, correct, incorrect), including a pick whose team is not in the actual game. "Dead" comes from the same rule as the cards: `pickReach`/`canWinSlot` (`lib/reach.ts`) if the 4/7 plan has landed, else the UI plan's `getPickState`. No pick on a slot: line `No pick` in muted text.
- Before lock and the shown player is not you: no overlay, `<PicksHidden>` above the bracket; results still shown. `bracket: null`: `The playoff bracket shows up here once it is announced.` (`no_bracket`) or `The playoff games are not set up yet. Check back soon.` (`not_set_up`), no skeleton forever. Loading: four skeleton cards. Error: `Couldn't load the bracket. Reload the page to try again.`
- Motion: none on load; `motion-safe` 150ms fade when the round changes. Every card links to its game page (`SeasonLink`).

- [ ] **Step 1: `GameCard` `matchup`.** Add the prop and the two row kinds to `team-row.tsx`. A placeholder or predicted row is never selectable. `playerBracket` and `placeholderLabel` in `lib/season-bracket.ts` with tests in `tests/season-bracket.test.ts`: picks on slots 2 and 5 → `{2: …, 5: …}`, bowl picks ignored; label with slot 2's teams known → `Winner of Texas A&M vs Miami` (team `name`s), unknown → `Winner of First Round game 2` (slot order within its round).
- [ ] **Step 2: Run** `npm test` → PASS after implementing.
- [ ] **Step 3: Build the page and components** per Design. Data: `useSeasonBracket(year)`, `usePicks({ userId: player, year })`, `useGames(year)` for eliminated teams.
- [ ] **Step 4: Verify** with playwright-cli at 320, 375, 1280px and 200% zoom, screenshots in `.baseline/`:
  - `/bracket?year=2025`: results only → real 2025 bracket; pick a player with a busted bracket → correct/incorrect marks, a picked team that never reached the slot still named, champion band in their team colour, readable.
  - `/bracket?year=$MOCK` (locked seed, games in progress): predicted sides dashed, placeholders worded; round buttons and swipe both change rounds; keyboard only works.
  - `npm run db:seed-mock -- --open` (dump first): as player A, your own overlay shows; choosing B shows the notice, and DevTools shows the picks response has no B rows. Restore.
  - `/bracket?year=2026` → the `no_bracket` sentence. Nav shows `Bracket`, lit on the page; the year stays in every link.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: bracket page with results and player picks"`

---

### Task 5: README and release

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README.** "Picks": everyone's picks are hidden until the first game of the season kicks off, then shown to all; the countdown shows the time left. "Bracket": `/bracket` shows results and any player's bracket; `npm run db:check-brackets` checks stored playoff picks (read-only).
- [ ] **Step 2: Verify.** `npm test && npm run typecheck && npm run build` → pass. `npm run db:check-brackets` → OK. Browser: every route with `?year=2024`, `2025`, `$MOCK`, `2026` loads without a console error at 375px.
- [ ] **Step 3: Commit** — `git add -A && git commit -m "docs: bracket and hidden picks"`
- [ ] **Step 4: PR description** lists the behavior changes: picks hidden until lock on every page and API; `POST /api/standings` refuses before lock; `GameWithTeams` teams nullable; new `/bracket`. No migration. Drop `fp_phase5` after merge only when the owner says so.

---

## Cross-phase notes

- **Phase 6** (`2026-12-02-phase-6-site-picks.md`) consumes: `applyBracketPick`, `pruneBracket`, `pickedLoser`, `nextSlot`, `clearedPickMessage`, `roundHeading`, `bracketTreeColumns` (Task 1); `PicksWindow`, `picksWindow`, `loadPicksWindow`, `canSeePicks`, `<LockCountdown>`, `<PicksHidden>` (Task 2); `SeasonBracket`, `useSeasonBracket`, `playerBracket`, `placeholderLabel` (Tasks 3–4); `GameCard`'s `matchup` (Task 4). It adds the `Change my picks` link left as a comment in Task 2 Step 5.
- **Phase 4/7 plan:** its Part B merges after this plan and switches the bracket page's `getPickState` calls to its `ReachContext` argument. It shares `lib/pick-lock.ts` (`getLockAt`, `isLocked` theirs; `PicksWindow`, `picksWindow`, `canSeePicks`, `formatCountdown` ours; `hideUntilLock` theirs) and `lib/reach.ts` (`pruneWinners`; `pruneBracket` adds the complete-matchup rule on top). Its countdown text becomes `<LockCountdown>`. Its `/api/scoring` passes `tests/picks-visibility.test.ts` through `hideUntilLock`.
- **Phase 3 plan:** routes here use `parseSeasonParam` when it exists. Its suggestion to lock on a CFBD "started" status is not adopted: the lock is already the earliest kickoff, and Phase 2's sync writes kickoff time changes.
- **Phase 7:** 7.1 fills future CFP games with `applyBracketPick` on a scenario's winners and shows them with `matchup`; 7.2 counts a pending pick only if `pruneBracket` keeps it against real results; 7.3 shows tiebreakers, which are picks too: hide them before lock with `canSeePicks`; 7.6 and 7.7 must load the window (`tests/picks-visibility.test.ts` fails otherwise).
- **Phase 8:** a lock receipt can key off `loadPicksWindow(season).state === "locked"`.
- **Phase 9:** 9.1 tokens replace the UI plan's if landed; 9.2 easy mode switches the bracket to the round view; 9.5's mock season (2099) is the test data; Phase 5 needs nothing new from 9.5.
- **Shared files:** `lib/pick-lock.ts`, `lib/reach.ts`, `tests/pick-lock.test.ts` (4/7 plan), `components/game-card/{game-card,team-row}.tsx` (UI plan, 4/7, 3.3), `components/navigation.tsx` (UI plan, Phase 6), `db/types.ts`, `app/api/picks/route.ts` and `lib/api/picks.ts` (Phase 2, 6), `app/api/standings/route.ts`, `lib/api/query-keys.ts`, `tests/route-access.test.ts`, `README.md`, `package.json`.

## Open questions for the owner

1. **Lock per game or all at the first bowl?** The 2026-11-29 decision says every pick locks before the first bowl; Phase 6's section still lists it as open. Recommended and assumed: all picks lock at the season's first kickoff (bowl or playoff).
2. **Do admins see picks before lock?** Recommended and assumed: no; "hidden until lock for everyone" includes the admin on the site (the CSV report on `/admin` still lists picks it changed).
3. **Bracket on phones: swipe or buttons?** The spec says swipe; 9.2 forbids gesture-only actions. Recommended and assumed: round buttons, with swipe as an extra.
4. **A later pick whose opponent is no longer known.** Changing a first-round pick that fed one semifinal leaves the championship pick's opponent unknown. Recommended and assumed: clear it too and name it, because a stored pick needs both teams; the player re-picks it with one tap once the semifinal is picked.
5. **Who has picked, before lock.** The players list and standings already show who has made picks (not what). Recommended and assumed: fine to show.
