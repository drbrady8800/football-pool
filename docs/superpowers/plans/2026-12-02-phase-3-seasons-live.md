# Phase 3 — Seasons & Live Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scores of the open season update themselves when people visit, without a CFBD call per visitor, and a live scoreboard strip shows games in progress, who picked whom, and how the leaderboard would look if they ended now; plus the rest of 3.1 (season list from configs, one season parser for every route).

**Architecture:** Three pure modules make every decision: `lib/live.ts` (status and labels), `lib/live-sync.ts` (CFBD scoreboard → live column updates) and `lib/auto-sync.ts` (whether a sync is due, under a monthly call budget). `db/utils/auto-sync.ts` claims a run with one compare-and-set on a `sync_state` row (single flight across serverless instances), runs it, and records it. The public `GET /api/scoreboard` route is both the trigger (the strip queries it on every dashboard page) and the reader (a snapshot cached by season tag). Results still have exactly one writer: Phase 2's `updateGames`; the scoreboard writes only live status, period, clock and scores of unfinished games.

**Tech Stack:** Next.js 16.4 (`proxy.ts`, `unstable_cache`, `revalidateTag`), React 19.3, TypeScript 7, Tailwind 4, TanStack Query 5, Drizzle 0.45 on `pg`, Clerk, `node:test` through `tsx`. No new dependencies.

**Spec:** `docs/v2-plan.md`, "Phase 3 — Seasons & live data" (3.1, 3.2, 3.3), "Ground rules", "Owner decisions", Phase 9.2 (always-on rules). Builds on `docs/superpowers/plans/2026-11-29-phase-2-data-model.md` (its Interfaces, "Found while planning" and "Cross-phase notes"); sits beside `docs/superpowers/plans/2026-11-29-independent-ui.md` (do not re-plan its items).

## Global Constraints

- **Runs after Phase 2 is merged.** Use, do not re-create: `planGameSync`, `winnerFromScore`, `SyncGame`, `ApiGame` (`lib/game-sync.ts`); `updateGames`, `ingestGames` (`db/utils/ingest-games.ts`); `scoreSeasonPicks` (`db/utils/score-season-picks.ts`); `getSeasonConfig`, `seasonConfigs`, `requireSeasonConfig`, `NoSeasonConfigError` (`config/seasons`); `SeasonConfig`, `CHAMPIONSHIP_SLOT` (`lib/cfp.ts`); `seasonTag`, `getSeasonStandings` (`db/utils/season-standings.ts`); `rankByPoints`, `formatOrdinal`, `computeStandings` (`lib/scoring.ts`); `parseYear`, `resolveYear`, `withYear`, `useYearHref` (`lib/year.ts`, year context); `withPublic`/`withAdmin` (`lib/server/viewer.ts`); `apiFetch` (`lib/api/client.ts`); `invalidateSeason`, `queryKeys` (`lib/api/query-keys.ts`). If any is missing, stop: Phase 2 has not landed.
- **Results are public; signing in is only for taking part.** Reads are `withPublic`, writes and admin status `withAdmin`; every handler is `export const METHOD = withX(...)` and is listed in `tests/route-access.test.ts` `EXPECTED`.
- **Closed seasons are never auto-synced.** Auto-sync runs only for a season whose config exists, has `closed: false`, and is not after `getBowlYear()` (the real calendar, never `currentSeason()`), and is never the mock season (`isMockSeason`, 9.5). Phase 2's rule stands: sync never changes a complete game of a closed season.
- **CFBD from the server only** (`lib/server/cfbd.ts`, `server-only`). No public response carries the key, a CFBD error message, a URL or a call count; `last_error` is shown only to admins. No `NEXT_PUBLIC_` variable is added.
- **Call budget:** at most one CFBD round per sync interval per season, whatever the number of visitors. Auto-sync is **off unless** `VERCEL_ENV === "production"` or `AUTO_SYNC=1`; `AUTO_SYNC=0` turns it off everywhere (kill switch). Previews and local dev never spend calls unless asked.
- **Frontend work (owner):** implementers of UI steps invoke the `frontend-design` skill (Skill tool) before writing UI code; the design decisions in Task 8 are final, use the skill to execute and critique them. Mobile-first: check 320, 375 and 1280px.
- **9.2 always-on, verbatim:** "WCAG AA contrast; plain words on every button and label …; no hover-only or gesture-only actions; "Saved" after every change; plain-language errors that say what to do next; … works at 200% browser zoom." Copy: sentence case, plain verbs, no middle dots, no `→` after link text (UI plan rule). Color is never the only signal.
- **Tokens:** use what `app/globals.css` already defines (UI plan / 9.1: `font-display`, goldenrod, turf, miss, drained, ink); add no hex values in components.
- **"Light testing only":** `node:test` via `npm test` for the pure modules; DB and UI are verified by script and browser (playwright-cli skill).
- **Own database.** Execution runs in its own worktree (`.worktrees/v2-phase-3`, branch `v2-phase-3`) whose `.env.local` points at its own database `fp_phase3` in the shared `football-pool-postgres` container, created like the 4/7 plan's: `createdb -U admin fp_phase3`, load `/Users/declanbrady/Desktop/football-pool/.baseline/db.sql`, point `.env.local` at it with `sed -i ''` (never print it), `npm run db:migrate && npm run db:seed-mock` (9.5). Before any step that writes to it: `DB=$(node --env-file=.env.local -e 'console.log(new URL(process.env.POSTGRES_URL).pathname.slice(1))')`, refuse if `$DB` is `verceldb` (the shared one), then `docker exec football-pool-postgres pg_dump -U admin "$DB" > .baseline/phase3-<task>.sql`; restore it after verification. Never print or commit values from `.env.local`.
- **Migrations:** `npx drizzle-kit generate --name <name>`; never hardcode a number; never edit a pushed migration. Additive only, must work with the old code still serving. If another phase's migration merges to main first, delete this branch's unpushed migration and its snapshot/journal entry, rebase, and regenerate (Drizzle skips a migration whose journal `when` is older than the last applied one).
- Route handlers that write results call `revalidateTag(seasonTag(season), { expire: 0 })` after the write commits; `db/utils` never imports `next/cache` (scripts must run).
- 2 spaces, no trailing commas; do not run `npm run prettier`. Every task ends with `npm test && npm run typecheck` passing and a commit; UI tasks also `npm run build`.
- Out of scope: Vegas odds; 4.6's swipeable all-games strip (the 4/7 plan's home-only `GamesStrip`, which takes over the live scores on `/`); bracket UI (Phase 5); pick lock (Phase 6).

## Deliberate behavior changes

Anything else that differs is a bug in this work.

1. A game in progress has no winner and its picks have no points until CFBD marks it complete (today a leader is written as winner). An early winner left in the DB is cleared at the next sync of an open season.
2. In production, visiting any dashboard page keeps the open season's scores current (every 5 minutes while a game is live, every 12 hours otherwise). The admin buttons still work and count as a sync.
3. A sticky strip of live games appears under the header while games of the current season are live, about to start, or just finished.
4. Every API route answers a bad `year` (`abc`, `2025.5`, `1999`, a future year) with 400 and one message; today some parse `2025.5` as 2025.
5. The season selector lists configured seasons (and the current one), with a visible "Season" label.

## Review Focus

1. CFBD slow, down, rate-limited, or key missing in production: pages and the strip still load with the last data and "Updated N min ago"; no CFBD text reaches the public; the next try waits 10 minutes, not the next visitor. → Tasks 5, 6, 7
2. Thirty visitors open the site in the same second at kickoff: exactly one scoreboard call (plus at most one `/games` call). → Tasks 5, 6
3. A game tied or 0–0 in progress: no winner, both scores shown, left out of "If games ended now". → Tasks 1, 7
4. A neutral-site bowl that CFBD's scoreboard lists home/away opposite to the DB: each score lands on the right team. → Task 4
5. A phone at 200% zoom, or a short landscape screen, with the sticky header and the strip: content stays reachable (strip stops sticking on short viewports), no horizontal page scroll, every chip reachable without swiping. → Task 8

## File Structure

| File | Responsibility |
|---|---|
| `lib/live.ts` (new) | Pure: live window, display status, status label |
| `lib/live-sync.ts` (new) | Pure: CFBD scoreboard + DB games → live column updates |
| `lib/auto-sync.ts` (new) | Pure: settings from env, whether and which sync is due |
| `lib/scoreboard.ts` (new) | Pure: games + pick counts + scoring data → strip snapshot |
| `lib/server/cfbd.ts` | + `fetchScoreboard`, request timeout |
| `lib/server/season-param.ts` (new) | One `year` parser for every route |
| `db/schema/{games,syncState,cfbdCalls}.ts`, one migration | Live columns, sync state, monthly call count |
| `db/utils/auto-sync.ts` (new) | Claim, run, record a sync; admin status |
| `db/utils/scoreboard.ts` (new) | Load and cache the snapshot |
| `app/api/scoreboard/route.ts`, `app/api/admin/sync-status/route.ts` (new) | Public strip data + trigger; admin status |
| `lib/api/scoreboard.ts`, `lib/api/hooks/use-scoreboard.ts` (new) | Client fetch and polling |
| `components/live/{scoreboard-strip,live-game-chip,if-ends-now}.tsx` (new) | Strip UI |

---

### Task 1: No winner until the game is final (3.2 bug)

**Files:**
- Modify: `lib/game-sync.ts` (the API-game winner in `planGameSync` only), `db/utils/score-season-picks.ts`

**Recommended to land in Phase 2 instead** (execution schedule, item "Early-winner rule"): if Phase 2 already ships "no winner until final" and the points clearing, this task only adds whichever tests below are missing and skips Steps 3 and 5.
- Test: `tests/game-sync.test.ts`

**Interfaces:**
- Consumes: Phase 2 `planGameSync`, its test helpers (`run`, `apply`, `fresh`, `slot`, `api`).
- Produces: no winner unless CFBD says `completed` and the points are two different numbers. As built in Phase 2 (`57f7aec`), `winnerFromScore(game: Pick<ApiGame, "homePoints" | "awayPoints">, homeId: string | null, awayId: string | null): string | null` only compares points and is also used for complete DB games, so keep its signature and change only the API-game call in `planGameSync` to `api.completed && scored ? winnerFromScore(…) : null`. `scoreSeasonPicks(tx, season, { onlyUnscored })` keeps its signature; it scores only games with `is_complete AND winning_team_id IS NOT NULL`, and when `onlyUnscored` is false it also sets `points_earned = NULL` on picks of the season's games that are not complete or have no winner (only where not already null).

- [ ] **Step 1: Write the failing tests** (append to `tests/game-sync.test.ts`)

```ts
test("a game in progress has no winner, even with a lead; its scores are kept", () => {
  const db = apply(fresh, run(fresh, [api("Oklahoma", "Alabama", { homePoints: 3, awayPoints: 9 })]));
  assert.deepEqual([slot(db, 1).winningTeamId, slot(db, 1).homeTeamScore, slot(db, 1).awayTeamScore], [null, 3, 9]);
});
test("an early winner left by the old rule is cleared while the game is unfinished", () => {
  const early = fresh.map((g) => g.cfpSlot === 1 ? { ...g, winningTeamId: "Alabama", homeTeamScore: 3, awayTeamScore: 9 } : g);
  const p = run(early, [api("Oklahoma", "Alabama", { homePoints: 10, awayPoints: 9 })]);
  assert.equal(p.updates.find((u) => u.id === slot(early, 1).id)?.set.winningTeamId, null);
});
test("a tie at full time is no winner until CFBD says completed with different scores", () => {
  const db = apply(fresh, run(fresh, [api("Oklahoma", "Alabama", { homePoints: 21, awayPoints: 21 })]));
  assert.equal(slot(db, 1).winningTeamId, null);
});
```

- [ ] **Step 2: Run.** `npm test` → the first two FAIL (winner is "Alabama"/"Oklahoma").
- [ ] **Step 3: Implement** the `winnerFromScore` rule above and the `scoreSeasonPicks` SQL change (two `UPDATE … FROM games` statements in the same transaction it already runs in).
- [ ] **Step 4: Run.** `npm test && npm run typecheck` → pass; every Phase 2 game-sync test still passes.
- [ ] **Step 5: Verify on the own DB** (`pg_dump` first, see Global Constraints). In psql: pick one incomplete 2025 game, set one of its picks' `points_earned` to its `point_value`. Run `.baseline/score.ts` (calls `db.transaction((tx) => scoreSeasonPicks(tx, 2025, { onlyUnscored: false }))`) → that pick's `points_earned` is NULL; `SELECT game_id, sum(points_earned) … GROUP BY 1` for complete games is identical before and after. The winner-clearing path is covered by the unit tests here and exercised end to end in Task 6. Restore the dump.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "fix: no winner or points until a game is final"`

---

### Task 2: One season parser and a season list from configs (3.1)

**Files:**
- Create: `lib/server/season-param.ts`, `tests/season-param.test.ts`
- Modify: `lib/year.ts`, `tests/year.test.ts`, `lib/contexts/year-context.tsx`, `components/year-selector.tsx`, `app/api/{games,games/[gameId],picks,standings,standings/all,teams,users}/route.ts`

**Interfaces:**
- Consumes: Phase 2 `parseYear(raw, currentYear)`, `seasonConfigs`, `getBowlYear()`.
- Produces:

```ts
// lib/year.ts (pure)
selectableSeasons(configSeasons: number[], currentYear: number): number[] // unique, newest first: configured seasons from 2024 to currentYear, plus currentYear
// lib/server/season-param.ts
parseSeasonParam(raw: string | null | undefined, currentYear?: number, extra?: readonly number[]): { ok: true; season: number } | { ok: false; response: Response }
// valid = parseYear(raw, currentYear ?? getBowlYear(), extra ?? extraSeasons()) — 9.5's server helpers in lib/server/current-season.ts,
// so ?year=2099 works on a local database only; raw null/undefined/"" → currentYear when passed, else currentSeason() (9.5);
// invalid → 400 { error: "Unknown season. Pick a season from the list." }
```

- [ ] **Step 1: Failing tests.** `tests/year.test.ts`: `selectableSeasons([2024, 2025, 2026], 2026)` → `[2026, 2025, 2024]`; `([2024, 2025, 2027], 2026)` → `[2026, 2025, 2024]` (a future config is hidden, the current year always shown); `([2025, 2025], 2025)` → `[2025]`; `([2019, 2025], 2025)` → `[2025]`. `tests/season-param.test.ts`: `null`, `undefined`, `""` → `{ ok: true, season: 2026 }` with `currentYear` 2026; `"2025"` → 2025; `"abc"`, `"2025.5"`, `" 2025"`, `"1999"`, `"2027"` → `ok: false` and `response.status === 400`, body `error` equals the message above.
- [ ] **Step 2: Run** `npm test` → FAIL. **Implement** both. `parseSeasonParam` wraps `parseYear`; it never throws.
- [ ] **Step 3: Routes.** Every `yearParam ? parseInt(…) : getBowlYear()` and `Number(body.year)` (standings POST: `parseSeasonParam(body.year == null ? null : String(body.year))`) becomes `parseSeasonParam`; on `!ok` return `result.response`. Remove the per-route `invalidYear` helpers. `git grep -nE "parseInt\(yearParam|Number\(body\.year" app/api` → nothing.
- [ ] **Step 4: Selector.** Invoke `frontend-design` first. `useYear().seasons` (9.5 Task 3) becomes `selectableSeasons(seasonConfigs.map((c) => c.season), getBowlYear())` followed by the provider's `extraSeasons` (deduplicated); `YearSelector` keeps rendering `useYear().seasons` with `seasonLabel(y)` (9.5), so the local Test season stays last. The trigger reads `Season 2025`: a visible muted `Season` word before the value inside the trigger (so the label never wraps the header at 320px), `aria-label="Season"`, 44px tall below `sm`, no fixed width. Options read just the year. Keep Phase 2's sticky-year behavior untouched.
- [ ] **Step 5: Verify.** `npm test && npm run typecheck && npm run build`. `curl -s -o /dev/null -w '%{http_code}' 'localhost:3000/api/games?year=2025.5'` → 400, same for `standings` POST with `{"year":"abc"}`; `?year=2025` → 200. Browser at 320/375/1280: "Season" is visible or announced, the list is newest first, choosing 2024 still sticks across pages (Phase 2 Task 11 regression). Season-scoped query keys: `git grep -n "queryKey" lib/api/hooks` — every games/picks/standings key takes the season.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: one season parser for every route; seasons listed from configs"`

---

### Task 3: Live columns, sync state and call count (schema)

**Files:**
- Modify: `db/schema/games.ts`, `db/schema/index.ts`, `db/mock-season/write.ts` (9.5, merged before this plan)
- Create: `db/schema/syncState.ts`, `db/schema/cfbdCalls.ts`, one generated migration

**Interfaces:**
- Produces on `games`: `liveStatus: text('live_status', { enum: ['scheduled', 'in_progress', 'completed'] })` nullable, check `games_live_status_valid`; `period: integer('period')` nullable; `clock: text('clock')` nullable. `liveStatus` is the last scoreboard status; `isComplete` stays the only "final" that scoring trusts.
- Produces table `sync_state`: `season integer pk`, `claimed_at`, `finished_at`, `last_live_at`, `last_full_at`, `last_error_at` (all `timestamp`, nullable), `last_error text`, `cfbd_calls_remaining integer`. Exported type `SyncStateRow` = `InferSelectModel<typeof syncState>`.
- Produces table `cfbd_calls`: `month text pk` (`YYYY-MM`, UTC), `calls integer not null default 0`.
- `GameWithTeams` (inferred) gains the three columns automatically; no route changes.

- [ ] **Step 1: Schemas**, then `npx drizzle-kit generate --name live-scores-and-sync-state`. The SQL is three `ADD COLUMN`, one check, two `CREATE TABLE`: additive, the old code ignores them. Do not hand-edit beyond what is generated.
- [ ] **Step 2: Prove it on a copy.** `pg_dump` the own DB, `createdb p3_copy` in the container, load the dump, `POSTGRES_URL=postgres://…/p3_copy npm run db:migrate` (print the database name first) → succeeds; `\d games` shows the three columns; a fresh `createdb p3_empty` migrated from zero → succeeds. Drop both.
- [ ] **Step 3: Apply** to the own DB: `npm run db:migrate`, then `npx drizzle-kit check && npx drizzle-kit generate` → "No schema changes".
- [ ] **Step 3b: Mock season.** `writeMockSeason` writes the three columns as 9.5's Task 2 Step 2.4 specifies (final → `completed`; in progress → `in_progress`, period 2, clock `7:42`; upcoming and placeholders → `scheduled`). `pg_dump`, `npm run db:seed-mock`, check in SQL, restore.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "feat: live score columns and sync state"`

---

### Task 4: CFBD scoreboard and live updates (pure planner)

**Files:**
- Modify: `lib/server/cfbd.ts`, `tests/cfbd.test.ts`
- Create: `lib/live.ts`, `lib/live-sync.ts`, `tests/live.test.ts`, `tests/live-sync.test.ts`, `tests/fixtures/cfbd-scoreboard.json`

**Interfaces:**
- Produces from `lib/server/cfbd.ts`:

```ts
interface ScoreboardApiGame {
  id: number; startDate: string; status: string;           // "scheduled" | "in_progress" | "completed" seen; anything else is ignored
  period: number | null; clock: string | null;
  homeTeam: { id: number; name: string; points: number | null };
  awayTeam: { id: number; name: string; points: number | null };
}
fetchScoreboard(): Promise<{ games: ScoreboardApiGame[]; callsRemaining: number | null }> // GET /scoreboard?classification=fbs
// callsRemaining: the X-CallLimit-Remaining response header as an integer, else null
```

  `cfbdGet` gets `signal: AbortSignal.timeout(8000)`; a timeout fails like any other CFBD error (path and "timed out", no URL host or key).
- Produces from `lib/live.ts` (pure, `import type` only):

```ts
type LiveStatus = "scheduled" | "in_progress" | "completed";
type LiveGame = { gameDate: Date | string; isComplete: boolean; liveStatus: LiveStatus | null; period: number | null; clock: string | null };
LIVE_WINDOW_BEFORE_MS = 10 * 60_000; LIVE_WINDOW_AFTER_MS = 8 * 3_600_000;
isInLiveWindow(game: Pick<LiveGame, "gameDate" | "isComplete">, now: Date): boolean // !isComplete && kickoff-10min <= now <= kickoff+8h
displayStatus(game: LiveGame, now: Date): "upcoming" | "live" | "final"
// final: isComplete, or liveStatus "completed"; live: liveStatus "in_progress" and in the live window; else upcoming
formatLiveStatus(game: LiveGame): string // "Final" | "Halftime" | "Q3 4:12" | "OT 0:45" | "2OT" | "Live" | ""
```

- Produces from `lib/live-sync.ts` (pure):

```ts
type LiveDbGame = { id: string; homeTeamName: string | null; awayTeamName: string | null; gameDate: Date; isComplete: boolean;
  homeTeamScore: number | null; awayTeamScore: number | null; liveStatus: LiveStatus | null; period: number | null; clock: string | null };
type LiveSet = Partial<Pick<LiveDbGame, "homeTeamScore" | "awayTeamScore" | "liveStatus" | "period" | "clock">>;
planLiveUpdate(input: { dbGames: LiveDbGame[]; scoreboard: ScoreboardApiGame[] }): { updates: { id: string; set: LiveSet }[]; finishedIds: string[] }
```

  Matching: unordered pair of team names (trimmed, case-insensitive) among `!isComplete` rows, kickoff within 36h of `startDate`; the caller passes only one season's rows. Scores are written in the DB row's orientation; scores only when status is not `scheduled` and the points are numbers. An update holds only changed fields. Never writes `isComplete`, `winningTeamId`, team ids or `gameDate`. `finishedIds` = matched rows whose scoreboard status is `completed`.

- [ ] **Step 1: Capture a fixture.** One real call: `node --env-file=.env.local --conditions=react-server --import tsx -e '…fetchScoreboard()…'` writing the first three games to `tests/fixtures/cfbd-scoreboard.json` (no headers, no key). If the live field names differ from `ScoreboardApiGame`, adjust the interface to the real response and note it in the commit body. Add one hand-edited entry with `status: "in_progress"`, `period: 3`, `clock: "04:12"` if none is live today.
- [ ] **Step 2: Failing tests.** `tests/cfbd.test.ts`: `fetchScoreboard` with a mocked `fetch` returning the fixture and header `X-CallLimit-Remaining: 812` → `callsRemaining` 812; without the header → null; a never-resolving fetch is aborted (mock `AbortSignal.timeout` short or assert the signal is passed). `tests/live.test.ts`:

```ts
const g = (o: Partial<LiveGame> = {}): LiveGame => ({ gameDate: "2026-12-20T20:00:00Z", isComplete: false, liveStatus: null, period: null, clock: null, ...o });
const at = (iso: string) => new Date(iso);
test("live window: 10 minutes before kickoff to 8 hours after, never when complete", () => {
  assert.deepEqual(["2026-12-20T19:49:00Z", "2026-12-20T19:50:00Z", "2026-12-21T04:00:00Z", "2026-12-21T04:01:00Z"]
    .map((t) => isInLiveWindow(g(), at(t))), [false, true, true, false]);
  assert.equal(isInLiveWindow(g({ isComplete: true }), at("2026-12-20T21:00:00Z")), false);
});
test("display status", () => {
  const now = at("2026-12-20T21:00:00Z");
  assert.deepEqual([g(), g({ liveStatus: "in_progress" }), g({ liveStatus: "completed" }), g({ isComplete: true }),
    g({ liveStatus: "in_progress", gameDate: "2026-12-19T20:00:00Z" })].map((x) => displayStatus(x, now)),
    ["upcoming", "live", "final", "final", "upcoming"]);
});
test("status label", () => {
  const live = (period: number | null, clock: string | null) => formatLiveStatus(g({ liveStatus: "in_progress", period, clock }));
  assert.deepEqual([live(3, "04:12"), live(1, "00:15:00"), live(2, "0:00"), live(5, "0:45"), live(6, null), live(null, null)],
    ["Q3 4:12", "Q1 15:00", "Halftime", "OT 0:45", "2OT", "Live"]);
  assert.equal(formatLiveStatus(g({ isComplete: true })), "Final");
  assert.equal(formatLiveStatus(g()), "");
});
```

  `tests/live-sync.test.ts` (fixture-shaped games built inline):
  - in-progress game matched in DB orientation → `{ liveStatus: "in_progress", period: 3, clock: "04:12", homeTeamScore, awayTeamScore }`;
  - scoreboard home/away swapped against the DB → scores swapped back (Review Focus 4);
  - same values as stored → no update; only the clock changed → `set` is `{ clock }` only;
  - `scheduled` with points null → only `liveStatus`, scores untouched;
  - `completed` → in `finishedIds`, scores written, no `isComplete`/`winningTeamId` key anywhere in `updates`;
  - a complete DB row, a pair not in the DB, a pair whose kickoff is 3 days away, and a status `"postponed"` → no update;
  - names differing only by case or outer spaces still match.
- [ ] **Step 3: Run** `npm test` → FAIL. **Implement** the three modules.
- [ ] **Step 4: Run** `npm test && npm run typecheck` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: cfbd scoreboard client and live update planner"`

---

### Task 5: When to sync (pure scheduler)

**Files:**
- Create: `lib/auto-sync.ts`, `tests/auto-sync.test.ts`

**Interfaces:**
- Consumes: `isInLiveWindow`, `LiveGame` (Task 4), `SeasonConfig`. `db/utils/auto-sync.ts` (Task 6) maps `SyncStateRow` (Task 3) to `SyncStateView`.
- Produces:

```ts
type SyncSettings = { liveIntervalMs: number; idleIntervalMs: number; errorBackoffMs: number; inFlightMs: number;
  monthlyCalls: number; autoShare: number };
type SyncStateView = { claimedAt: Date | null; finishedAt: Date | null; lastLiveAt: Date | null; lastFullAt: Date | null;
  lastErrorAt: Date | null; callsRemaining: number | null };
type SyncPlan = { kind: "live" | "full"; maxCalls: 1 | 2 } | { kind: "none"; reason: "in_flight" | "backoff" | "budget" | "fresh" | "idle" };
readSyncSettings(env: Record<string, string | undefined>): SyncSettings
// LIVE_SYNC_MINUTES default 5, clamped to >= 2; idle 12h; backoff 10min; in-flight 2min;
// CFBD_MONTHLY_CALLS default 1000; autoShare 0.8 (auto-sync may use 80% of the month, the rest is for admin and dev)
autoSyncEnabled(env: Record<string, string | undefined>): boolean // AUTO_SYNC "0" → false; "1" → true; else VERCEL_ENV === "production"
isAutoSyncSeason(config: SeasonConfig | null, currentYear: number): boolean // config && !config.closed && config.season <= currentYear && !isMockSeason(config.season)
monthKey(now: Date): string // UTC "YYYY-MM"
planAutoSync(input: { now: Date; state: SyncStateView | null; games: LiveGame[]; callsThisMonth: number; settings: SyncSettings }): SyncPlan
```

  Rules, first match wins: (1) `claimedAt` within `inFlightMs` and `finishedAt` missing or older than `claimedAt` → `in_flight`; (2) `lastErrorAt` within `errorBackoffMs` → `backoff`; (3) `callsThisMonth + 2 > monthlyCalls * autoShare`, or `callsRemaining !== null && callsRemaining < monthlyCalls * (1 - autoShare)` → `budget`; (4) any game in its live window → `live` (`maxCalls: 2`, the scoreboard plus `/games` if a game finished) when `lastLiveAt` is null or older than `liveIntervalMs`, else `fresh`; (5) any game with `liveStatus === "completed"` and not complete → `full` (`maxCalls: 1`) when `lastFullAt` older than `liveIntervalMs`; (6) any incomplete game → `full` when `lastFullAt` null or older than `idleIntervalMs`, else `fresh`; (7) `idle` (no games, or all complete).

- [ ] **Step 1: Failing tests** in `tests/auto-sync.test.ts`, one per rule above plus:
  - `readSyncSettings({})` → live 300000, monthly 1000; `{ LIVE_SYNC_MINUTES: "1" }` → 120000; `{ LIVE_SYNC_MINUTES: "x" }` → 300000;
  - `autoSyncEnabled`: `{}` → false; `{ VERCEL_ENV: "preview" }` → false; `{ VERCEL_ENV: "production" }` → true; `{ VERCEL_ENV: "production", AUTO_SYNC: "0" }` → false; `{ AUTO_SYNC: "1" }` → true;
  - `isAutoSyncSeason`: closed → false; null → false; season 2027 with current 2026 → false; the mock config (2099) with current 2099 → false; open 2026 → true;
  - a claim older than `inFlightMs` with no finish (a crashed run) → not `in_flight`;
  - budget: `callsThisMonth` 799 of 1000 → `budget`; 797 → runs; `callsRemaining` 150 → `budget`;
  - `monthKey(new Date("2026-12-31T23:59:59Z"))` → `"2026-12"`, `"2027-01-01T00:00:00Z"` → `"2027-01"`.
- [ ] **Step 2: Run** → FAIL. **Implement.** **Run** `npm test && npm run typecheck` → pass.
- [ ] **Step 3: Commit** — `git add -A && git commit -m "feat: auto-sync scheduler with call budget"`

---

### Task 6: Sync on visit, single flight (3.2)

**Files:**
- Create: `db/utils/auto-sync.ts`, `app/api/admin/sync-status/route.ts`, `.baseline/cfbd-stub.ts` (gitignored, verification only)
- Modify: `app/api/games/route.ts` (PUT/POST record the run), `tests/route-access.test.ts`, `.env.example`, `README.md` (env table)

**Interfaces:**
- Consumes: Tasks 3–5; Phase 2 `updateGames`, `getSeasonConfig`.
- Produces:

```ts
// db/utils/auto-sync.ts
type SyncOutcome = { ran: "live" | "full" | null; reason?: string; wrote: boolean };
syncIfStale(season: number, now?: Date): Promise<SyncOutcome>  // never throws; errors are recorded, logged, and returned as ran:null reason "error"
recordAdminSync(season: number, ok: boolean, error?: unknown): Promise<void> // admin Ingest/Update Games: counts one call, sets last_full_at or last_error
getSyncStatus(season: number): Promise<{ enabled: boolean; lastLiveAt: string | null; lastFullAt: string | null;
  lastError: string | null; lastErrorAt: string | null; callsThisMonth: number; autoLimit: number; callsRemaining: number | null }>
// GET /api/admin/sync-status?year= → { status }   (withAdmin)
```

  `syncIfStale`: (1) `autoSyncEnabled(process.env)` and `isAutoSyncSeason(getSeasonConfig(season), getBowlYear())`, else `{ ran: null, reason: "off" }`; (2) read the state row, the season's games (`gameDate`, `isComplete`, live columns) and this month's calls; `planAutoSync`; (3) **claim** with one statement: `INSERT INTO sync_state (season, claimed_at) VALUES ($1, now()) ON CONFLICT (season) DO UPDATE SET claimed_at = now() WHERE sync_state.claimed_at IS NOT DISTINCT FROM $seen RETURNING season` — no row means another instance won (`reason: "busy"`); (4) upsert `cfbd_calls` +1 per CFBD call made, before the call; (5) `live`: `fetchScoreboard` → `planLiveUpdate` over the season's rows (team names joined) → write all updates in one transaction, store `callsRemaining`; if `finishedIds` is non-empty, also `updateGames({ year: season })`; `full`: `updateGames`; (6) set `finished_at`, `last_live_at`/`last_full_at`, clear `last_error`; on error set `last_error` (message from `errorMessage`, max 300 chars) and `last_error_at`, and `finished_at`. `wrote` is true when any row changed. The admin PUT/POST in `app/api/games/route.ts` call `recordAdminSync` after `updateGames`/`ingestGames` (success or failure) so auto-sync does not repeat a fresh admin run.

  Settings: `.env.example` and the README env table gain `AUTO_SYNC` ("Optional. `1` turns on sync-on-visit outside production, `0` turns it off everywhere"), `LIVE_SYNC_MINUTES` ("Optional, default 5, minimum 2"), `CFBD_MONTHLY_CALLS` ("Optional, default 1000: your CFBD plan's monthly calls").

- [ ] **Step 1: Route test first.** Add `"admin/sync-status": { GET: "withAdmin" }` to `EXPECTED` → `npm test` FAILS until the route exists. Implement the route with `parseSeasonParam`.
- [ ] **Step 2: Implement `db/utils/auto-sync.ts`.** No `next/*` import.
- [ ] **Step 3: Stub CFBD.** `.baseline/cfbd-stub.ts`: a `node:http` server on port 4010 answering `/scoreboard` and `/games` from `.baseline/stub-{scoreboard,games}.json` (re-read per request, so a test edits them live), counting hits per path, printing the counts on `GET /__count`, adding `X-CallLimit-Remaining: 900`, and answering 503 when `.baseline/stub-down` exists. `.baseline/make-stub.ts` writes both JSON files from two incomplete games of the own DB (one bowl, one CFP slot), with their real kickoffs and team names.
- [ ] **Step 4: Verify on the own DB** (`pg_dump` first). Setup for this step only: `closed: false` in `config/seasons/2025.ts`, and in psql the two chosen 2025 games get `game_date = now() - interval '1 hour'`, `is_complete = false`, scores and winner null. Start the stub. A "trigger" here is `AUTO_SYNC=1 CFBD_API_URL=http://localhost:4010 node --env-file=.env.local --conditions=react-server --import tsx .baseline/sync.ts N`, which runs `Promise.all` of N `syncIfStale(2025)` calls and prints each outcome (Task 7 re-checks the same through the route).
  - 30 parallel triggers → `/__count`: scoreboard 1, games 0; `cfbd_calls` for this month = 1; the two games have `live_status = 'in_progress'`, period, clock, scores in DB orientation (swap one pair in the stub to check).
  - 30 more right away → counts unchanged (`fresh`).
  - `UPDATE sync_state SET last_live_at = now() - interval '10 minutes'`, mark one stub game `completed` in both JSON files, trigger → scoreboard 2, games 1; that game is complete with its winner and its picks scored; standings script shows the new points.
  - `touch .baseline/stub-down`, age `last_live_at` again, trigger → `last_error` set, nothing thrown, 30 more triggers within 10 minutes → no new stub hits (backoff).
  - `AUTO_SYNC` unset → no hits. `closed: true` restored in `2025.ts` with `AUTO_SYNC=1` → no hits for 2025. `GET /api/admin/sync-status?year=2025` as admin shows the error and call count; as a player → 403; signed out → 401.
  - Restore the dump; `git diff --exit-code config/`.
- [ ] **Step 5: Run** `npm test && npm run typecheck` → pass.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: sync the open season on visit, one run at a time, within the CFBD budget"`

---

### Task 7: Scoreboard snapshot and public route (3.3 data)

**Files:**
- Create: `lib/scoreboard.ts`, `db/utils/scoreboard.ts`, `app/api/scoreboard/route.ts`, `tests/scoreboard.test.ts`
- Modify: `tests/route-access.test.ts`

**Interfaces:**
- Consumes: Tasks 4–6; Phase 2 `seasonTag`, `rankByPoints`, `CHAMPIONSHIP_SLOT`; Phase 0 `computeStandings`, `SeasonScoringData`.
- Produces:

```ts
// lib/scoreboard.ts (pure)
type ScoreboardTeam = { id: string | null; name: string; abbreviation: string; color: string | null; logo: string | null; score: number | null };
type ScoreboardGame = { id: string; name: string | null; cfpSlot: number | null; pointValue: number; kickoff: string;
  status: "upcoming" | "live" | "final"; statusLabel: string; home: ScoreboardTeam; away: ScoreboardTeam;
  picks: { total: number; home: number; away: number } | null };   // null before kickoff
type ProjectedRow = { userId: string; name: string; points: number; rank: number; tied: boolean; move: number }; // move = current rank - projected rank
type ScoreboardSnapshot = { season: number; games: ScoreboardGame[]; ifEndsNow: ProjectedRow[] | null; pollAfterMs: number | null };
type Scoreboard = ScoreboardSnapshot & { updatedAt: string | null };  // last_live_at ?? last_full_at
buildScoreboard(input: { season: number; now: Date; games: (GameWithTeams)[]; pickCounts: Record<string, Record<string, number>>; scoring: SeasonScoringData }): ScoreboardSnapshot
// db/utils/scoreboard.ts
getScoreboardSnapshot(season: number): Promise<ScoreboardSnapshot> // unstable_cache, key ["scoreboard", String(season)], tags [seasonTag(season)], revalidate 30
countPicksByGame(season: number, gameIds: string[]): Promise<Record<string, Record<string, number>>> // gameId -> teamId -> picks; one GROUP BY
// GET /api/scoreboard?year= → { scoreboard: Scoreboard }   (withPublic, Cache-Control: no-store)
```

  Selection: games whose `displayStatus` is `live`; `upcoming` with kickoff within the next 60 minutes; `final` with kickoff within the last 8 hours. Order: live by kickoff, then upcoming by kickoff, then final newest first. `picks` only when `now >= kickoff` (others' picks stay hidden before lock, owner decision; counts are only taken for those games). `ifEndsNow`: null unless at least one live game has two different scores; otherwise winners = the leaders of those games, `totalScore` = the live championship's total when slot 11 is live, `computeStandings(scoring)` vs `computeStandings(scoring, { hypothetical: { winners, totalScore } })`, ranks from `rankByPoints`, rows in projected order. `pollAfterMs`: 30000 when any season game is in its live window; else the time until the next kickoff minus 10 minutes when that is under an hour (at least 60000); else null.

  Route: `parseSeasonParam`; when `autoSyncEnabled` and `isAutoSyncSeason`, `await syncIfStale(season)` (the claimant waits for its run, everyone else gets `fresh`/`busy` at once; the strip is a background query, so no page waits), then `revalidateTag(seasonTag(season), { expire: 0 })` if `wrote`; then the snapshot and `updatedAt` from `sync_state`. Any error → 500 `{ error: "Live scores couldn't load. They'll try again shortly." }`, details only in the server log.

- [ ] **Step 1: Failing tests.** `EXPECTED` gains `"scoreboard": { GET: "withPublic" }`. `tests/scoreboard.test.ts` with inline games (two teams each, `GameWithTeams`-shaped) and a small `SeasonScoringData`:
  - selection and order: one live, one starting in 30 minutes, one starting in 2 hours, one final 3 hours ago, one final 2 days ago → ids `[live, soon, final3h]`;
  - `picks` null for the upcoming game, `{ total: 3, home: 2, away: 1 }` for the live one;
  - live game 21–14: `ifEndsNow` moves the player who picked the leader up (`move` 1) and the other down (`move` -1); tied 14–14 → `ifEndsNow` null (Review Focus 3); a live championship 30–20 passes `totalScore: 50` (the player whose prediction is 50 gains the tiebreak);
  - `pollAfterMs`: 30000 with a live game; 20 minutes before the next kickoff → 600000; nothing within an hour → null;
  - `statusLabel` equals `formatLiveStatus` for live, "Final" for final.
- [ ] **Step 2: Run** → FAIL. **Implement** builder, loader and route.
- [ ] **Step 3: Verify** with the Task 6 setup (stub, own DB, `pg_dump` first): signed out, `curl -s localhost:3000/api/scoreboard?year=2025 | jq` → the two games live, counts present, `ifEndsNow` present, `updatedAt` set, no `error`/`lastError`/URL/key anywhere in the body (`grep -c collegefootballdata` → 0). `?year=abc` → 400. Make the stub change a score and age `last_live_at` → the next request shows the new score (tag revalidated, not 30s stale). Stub down → 200 with the previous data. Restore the dump; `git diff --exit-code config/`.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run build` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: public live scoreboard snapshot that triggers auto-sync"`

---

### Task 8: Live scoreboard strip (3.3 UI)

**REQUIRED:** invoke the `frontend-design` skill (Skill tool) before writing code. The decisions below are final.

**Files:**
- Create: `lib/api/scoreboard.ts`, `lib/api/hooks/use-scoreboard.ts`, `components/live/{scoreboard-strip,live-game-chip,if-ends-now}.tsx`
- Modify: `lib/api/query-keys.ts`, `app/(dashboard)/layout.tsx`, the game card's status line (`components/game-card/game-card.tsx` if the UI plan has landed, else `components/game-card/base-game-card.tsx`), `app/(dashboard)/admin/page.tsx` (one status line)

**Interfaces:**
- Consumes: Task 7 `Scoreboard`; `formatLiveStatus`, `displayStatus` (Task 4); `useViewer`-style `playerId` from Phase 1's viewer context; Phase 2 `useYear`, `formatOrdinal`.
- Produces:

```ts
getScoreboard(season: number): Promise<Scoreboard>                // lib/api/scoreboard.ts
queryKeys.scoreboard(season) -> ["scoreboard", season]
invalidateSeasonResults(client, season): Promise<void>            // games, picks, standings, users of the season
invalidateSeason(client, season)                                  // = invalidateSeasonResults + scoreboard + adminUsers (unchanged callers)
useScoreboard(season: number): UseQueryResult<Scoreboard>
// staleTime 15s, refetchOnWindowFocus true, refetchInterval: (q) => q.state.data?.pollAfterMs ?? false
// (TanStack does not poll hidden tabs). When the set of final game ids grows after the first load,
// call invalidateSeasonResults once, so leaderboard, games and player pages update without a reload.
<ScoreboardStrip />   // mounted once in the dashboard layout
```

**Design:**
- **Where:** directly under the header in the dashboard layout, full width. Always mounted and always queries the **current** season (`useYear().currentYear`: 9.5's `currentSeason()` passed down by the root layout, which is `getBowlYear()` unless `POOL_CURRENT_SEASON` is set locally), so every page visit is the 3.2 trigger. Rendered only when the selected year is the current season and `games` is non-empty; otherwise nothing (no empty box, no layout shift on pages without live games).
- **Sticky:** `sticky` under the header (`top-14` on phones, where the header is sticky; `top-0` from `sm`), only when the viewport is at least 600px tall (`[@media(min-height:600px)]:sticky`), so at 200% zoom or in landscape it scrolls away. Background `background`, 1px bottom `border`.
- **Row:** heading `Live scores` (sr-only on phones, visible `sm:`), then the chips in a horizontal row with `overflow-x-auto`, `snap-x`, 8px gap, 12px padding. The row also has a visible `Show all` / `Show fewer` text button at its end that switches to a wrapped grid (two columns on phones, `auto-fill` 220px from `sm`), so no chip needs a swipe (9.2). Last line, muted 12px: `Updated 3 min ago` from `updatedAt` (`Updating` before the first sync; when the query has errored but data exists: `Live scores paused. Trying again shortly.`).
- **Chip** (`LiveGameChip`, about 200px wide, `font-display` for abbreviations and scores, like the UI plan's scorebug): top line the short game name (CFP names shortened as in the UI plan) and `<PointsMarker value />`; two 40px team rows: logo (UI plan's `TeamLogo` if present), abbreviation, score right-aligned `tabular-nums`; the leader's row weight 800. Status line: a red-free live marker — a small filled ink dot plus the word `Live` before the label (`Live Q3 4:12`); `Starts 7:30 PM` for upcoming; `Final` for final. Picks line (when present): `12 of 32 picked MIA`. When the signed-in player picked in this game, their team's row gets the team-color fill (UI plan's picked-row rule, `readableInk`) and a sr-only "Your pick: ". The chip links to `/games/{id}` through `useYearHref`.
- **Score change:** when a team's score differs from the last render (kept in a ref per game id, nothing on first load), its numeral gets a 1.2s goldenrod background fade, `motion-safe:` only. No sound, no aria-live (polling would make screen readers chatter); the chip's accessible name carries the current score.
- **If games ended now** (`IfEndsNow`): a text button `If games ended now` under the row, only when `ifEndsNow` is non-null; it toggles (`aria-expanded`) a list of the top 5 projected rows plus the signed-in player's row if lower: rank (`formatOrdinal`), name, points, and the move as an icon plus words: `Up 2`, `Down 1`, `Same` (turf/miss/ink text, never color alone). One plain sentence above: `If every live game ended with the current score.`
- **Game cards:** the status line of a game card whose `displayStatus` is `live` reads `Live {formatLiveStatus}` with both scores; upcoming and final stay as the UI plan defines.
- **Admin:** under the Update Games button, one muted line from `GET /api/admin/sync-status`: `Auto-update: last run 3 min ago, 212 of 800 calls used this month` or `Auto-update failed 4 min ago: {lastError}. It tries again in 10 minutes.` or `Auto-update is off here (AUTO_SYNC).`

- [ ] **Step 1: Client data.** `getScoreboard`, the key, `invalidateSeasonResults`, `useScoreboard` as above; the admin mutation (`useAdminMutation`) keeps calling `invalidateSeason`.
- [ ] **Step 2: Components and placement** per Design. The layout stays a server component; the strip is a client component inside it.
- [ ] **Step 3: Verify** with playwright-cli at 320, 375 and 1280px, using the Task 6 setup (stub, own DB, `closed: false` in `2025.ts`, `AUTO_SYNC=1`, `pg_dump` first). The strip shows the current season only, so for this step also append `POOL_CURRENT_SEASON=2025` to `.env.local` (9.5's local-only switch; `echo >>`, never print the file) and remove that line afterwards.
  - Two live chips under the header on `/`, `/games`, `/leaderboard`; none on `?year=2024`.
  - Edit a stub score, age `last_live_at`: within one poll (≤ 30s) the score changes with the fade; with reduced motion emulated, no fade.
  - Mark a game completed in the stub: chip says `Final`, and without a reload the leaderboard and the player's page show the new points.
  - `Show all` reaches every chip by keyboard and touch; `If games ended now` opens, reads `Up 2`/`Down 1` with icons; a tied game is left out.
  - 200% zoom at 1280px and 375×600 landscape: the strip is not sticky, nothing is cut off, `document.documentElement.scrollWidth <= innerWidth`.
  - Stub down: last data stays with `Live scores paused. Trying again shortly.`; DevTools Network shows no CFBD host from the browser; hidden tab → no polling.
  - Contrast: axe or `web-design-guidelines` on the strip passes AA.
  - Restore the dump, remove the `POOL_CURRENT_SEASON` line and every local-only edit (`git diff --exit-code config/`).
- [ ] **Step 4: Critique** against Design from the screenshots (frontend-design self-critique); remove one thing.
- [ ] **Step 5: Run** `npm test && npm run typecheck && npm run build` → pass.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: live scoreboard strip"`

---

### Task 9: README and release

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README.** "Live scores": the strip, what triggers an update (a visit to any page of the open season, at most every `LIVE_SYNC_MINUTES` while a game is live and every 12 hours otherwise), that closed seasons are never touched, the monthly budget (auto-sync stops at 80% of `CFBD_MONTHLY_CALLS`; admin buttons still work), the admin status line, and the kill switch `AUTO_SYNC=0`. "Admin workflow": Update Games is now only needed to force a refresh or for a closed season. Remove any line saying scores update only from the admin button.
- [ ] **Step 2: Verify.** `npm test && npm run typecheck && npm run build` → pass. Browser: every route with `?year=2024`, `2025`, `2026` loads without a console error; with `AUTO_SYNC` unset, no request reaches CFBD (stub count 0).
- [ ] **Step 3: Commit** — `git add -A && git commit -m "docs: live scores and auto-update"`
- [ ] **Step 4: Owner release steps**, copied into the PR description:
  1. The migration is additive (three nullable columns, two new tables); old code ignores them. Previews migrate their own Neon branch.
  2. In Vercel production env, set `CFBD_MONTHLY_CALLS` to your CFBD plan's monthly calls (free tier: 1000) and, if your plan allows more, `LIVE_SYNC_MINUTES=2`. Leave `AUTO_SYNC` unset (production is on by default). To stop it, set `AUTO_SYNC=0` and redeploy (Vercel applies env changes on the next deploy).
  3. After deploy, open the site, then `/admin`: the status line shows a run within a minute or "nothing to do". Check `cfbd_calls` in the Neon console after the first live game day.

---

## Found while planning, left for later phases

- The scoreboard covers only CFBD's current week; a game it does not list is updated by the 12-hour `/games` run or the admin button → fine for bowls; revisit if a bowl is missed.
- `games` still has no CFBD id; live matching is by team pair within 36h, like Phase 2's sync. Adding `cfbd_id` would make both exact → later cleanup.
- Pick counts are exposed only for started games; Phase 7.7's summary endpoint should follow the same rule and can reuse `countPicksByGame`.
- 4.6 (swipeable games strip at the top of home, grouped by day) is the 4/7 plan's Task 8 (`GamesStrip`). Decided across plans: on `/` that strip carries the live scores (from `useScoreboard`) and `ScoreboardStrip` renders nothing there (it still queries, so the visit still triggers sync); every other page keeps this strip.

## Cross-phase notes

**Produced here, consumed later:**
- Phase 5 (bracket): `games.liveStatus/period/clock`, `displayStatus`, `formatLiveStatus` (`lib/live.ts`) for live slots; `useScoreboard(season)` for live scores; `LiveGameChip` visual language.
- Phase 6 (pick on site): `isInLiveWindow`/`displayStatus` can back the server lock check (a game CFBD reports started is locked even if `gameDate` is late); its pick writes call `revalidateTag(seasonTag(season), { expire: 0 })`, which also refreshes the strip's pick counts; `parseSeasonParam` for `PUT /api/picks/me`; add its route to `EXPECTED`.
- Phase 7: `countPicksByGame` (7.7 summary, same "after kickoff/lock" rule); `buildScoreboard` keeps calling `computeStandings(…, { hypothetical })`: the 4/7 plan deletes `POST /api/standings` and its client hooks but keeps that option for this caller; it adds `["scoring", season]` to `invalidateSeasonResults`; `invalidateSeasonResults` for new season-scoped keys.
- Phase 9: 9.1 tokens style the strip (no hex in components); 9.2 easy mode: the strip's `Show all` grid becomes one column under `data-easy`, chips use the scaled tokens; 9.5 mock season (merged before this plan): `isAutoSyncSeason` refuses it explicitly; Task 3 Step 3b makes its seed write the live columns so the strip shows locally; `parseSeasonParam` and the selector take its `extraSeasons()`/`currentSeason()` helpers.
- 3.2 replaces "admin must press Update Games" in every later plan's verification: with `AUTO_SYNC` unset locally, they still press it (or call `updateGames`).

**Files also touched by other phases (merge order):**
- `db/schema/games.ts` + a new migration — Phase 5/6/9.2 (`users.easy_mode`) may add migrations: whoever merges second regenerates (Global Constraints).
- `app/(dashboard)/layout.tsx` — UI plan Task 1 (header row), Phase 9.2 (`data-easy`, cookie read). Merge the UI plan first if possible; the strip goes directly under whatever header exists.
- `components/game-card/*` — UI plan Task 3 owns the card; this plan only changes the status line.
- `components/year-selector.tsx`, `lib/year.ts`, `tests/year.test.ts` — Phase 2 Task 11 (must be merged first).
- `app/api/{games,picks,standings,standings/all,teams,users}/route.ts` — Phase 6 (picks), Phase 7 (standings, picks summary): they should use `parseSeasonParam`.
- `lib/game-sync.ts` (`winnerFromScore` only), `db/utils/score-season-picks.ts` — Phase 2-owned.
- `lib/api/query-keys.ts`, `tests/route-access.test.ts`, `lib/server/cfbd.ts`, `.env.example`, `README.md`, `app/(dashboard)/admin/page.tsx` — touched by most phases; small, additive hunks.

## Open questions for the owner

1. **CFBD plan size.** Recommended and assumed: the free tier (1,000 calls a month), so live scores refresh every 5 minutes rather than the spec's ~2; set `LIVE_SYNC_MINUTES=2` and `CFBD_MONTHLY_CALLS` if you have a paid tier.
2. **Vercel cron during bowl season** (spec: optional). Recommended and assumed: none; visits are enough for a family pool and a cron spends calls when nobody watches.
3. **Strip while viewing a past season.** Recommended and assumed: hidden; live games belong to the current season, and "if games ended now" for 2026 on a 2024 page would confuse.
4. **"12 of 32 picked MIA" before kickoff.** Recommended and assumed: only from kickoff on, matching "others' picks hidden until lock".
5. **A game CFBD's scoreboard calls final before `/games` does.** Recommended and assumed: the chip says `Final` at once; points and the leaderboard follow in the same sync (usually seconds, at worst the next interval).
