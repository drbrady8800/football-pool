# Phase 9.5 — Mock Season for Local Testing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm run db:seed-mock` fills the local database with a made-up season (bowls, a full 12-team bracket with placeholder later rounds, games in every state, test players with no, partial and full picks); `npm run db:reset-mock` removes exactly that; neither can touch any database that is not on this computer.

**Architecture:** One pure builder (`db/mock-season/build.ts`) turns `now` and a phase (`live` or `open`) into teams, games, players, picks and scores, keyed by names. A thin writer maps names to ids and writes in one transaction, reusing Phase 2's `scoreSeasonPicks`. A pure URL guard (`lib/local-database.ts`) runs before any database module is imported. The mock season is season **2099**, labelled "Test season", with its config in `config/seasons/mock.ts`; `getSeasonConfig(2099)` finds it, but `seasonConfigs` (the real list) does not contain it. The year selector offers it only when the server's `POSTGRES_URL` is local.

**Tech Stack:** Phase 2's (Node 26, Next.js 16.4, React 19.3, TypeScript 7, Drizzle 0.45 on `pg`, `node:test` through `tsx`). No new dependencies.

**Spec:** `docs/v2-plan.md`, "Phase 9", item 9.5; "Suggested order" (9.5 right after Phase 2, before Phases 5 and 6). Builds on `docs/superpowers/plans/2026-11-29-phase-2-data-model.md` (assumed merged to `main`).

## Global Constraints

- Spec: "`npm run db:seed-mock` fills the **local** database with a made-up season: a bowl list, a full 12-team bracket with placeholder later rounds, games in every state (upcoming, in progress, final), a few test players with no, partial and full picks. `npm run db:reset-mock` removes it."
- Spec: "The script refuses to run unless `POSTGRES_URL` points at localhost, and nothing about it ships to production. It uses a mock season config next to the real ones, so the 2026 config can be filled in after Dec 6 without touching it." `config/seasons/2026.ts` is not edited by this plan.
- **Runs right after Phase 2 merges, before Phases 5 and 6.** If `lib/cfp.ts`, `config/seasons/index.ts`, `lib/year.ts` or `db/utils/score-season-picks.ts` is missing on `main`, stop: Phase 2 has not landed.
- From Phase 2 use only: `SeasonConfig`, `BracketSlot`, `CfpSlot`, `getSlotPointValue`, `resolveMatchups`, `validateSeasonConfig` (`@/lib/cfp`); `getSeasonConfig`, `seasonConfigs` (`@/config/seasons`); `scoreSeasonPicks(tx, season, { onlyUnscored })`; `parseYear`, `resolveYear`, `YEAR_STORAGE_KEY` (`@/lib/year`); `normalizePlayerName`, `playerNameKey` (`@/lib/players`); the schema in `db/schema`. Do not re-create any of them.
- Pure modules (`lib/local-database.ts`, `config/seasons/mock.ts`, `db/mock-season/build.ts`, `lib/year.ts`) import from `db/` and `lib/server/` with `import type` only, and never `server-only` or `process.env` (Phase 2 rule).
- **No mock code path runs in production.** The seed and reset scripts are not imported by `app/`; the only mock code in the deployed bundle is the inert config object, `isLocalDatabaseUrl`, and the selector's extra-season list, which is empty unless `POSTGRES_URL` is local.
- Mock data is recognised by marks, never by guesswork: games, picks and score predictions by `season = 2099`; users by an email ending `@mock.invalid` (RFC 2606: never deliverable); teams by `conference = 'Mock'` and a name in the mock config. A reset deletes nothing else.
- **Works on any local database migrated to Phase 2's schema** — one restored from the Phase 0 dump (`/Users/declanbrady/Desktop/football-pool/.baseline/db.sql`, then `npm run db:migrate`, as the 4/7 plan's `fp_phase47`) or one copied from `verceldb` (Phases 5 and 6). It needs no existing teams, users or seasons and creates everything it uses.
- "Light testing only": `node:test` for the guard and the builder; everything else by SQL and the browser (playwright-cli skill).
- **Execution:** its own worktree and its own database in the shared docker container (Task 1 Step 1). Every step that writes to the database takes a `pg_dump` into the worktree's `.baseline/` first. Never print or commit values from `.env.local`.
- 2 spaces, no trailing commas. Do not run `npm run prettier`. Every task ends with `npm test && npm run typecheck` passing and a commit.

## Why season 2099 is safe

- **No collision with a real season:** real seasons are calendar years with a config in `seasonConfigs` (2024, 2025, 2026, then one per year). 2099 is reached only if the pool runs for another 73 years; `tests/mock-season.test.ts` fails if a real config ever claims 2099.
- **Year selector and routes:** Phase 2's `parseYear` accepts 2024 to the current season only, so `?year=2099` is rejected by default. This plan adds an explicit extra-season list, `extraSeasons()`, that is `[2099]` only when the server's `POSTGRES_URL` passes the same local check as the seed; the root layout passes it to the client and Phase 3's `parseSeasonParam` uses it for every API route. Production and preview deployments (Neon) never list or accept it.
- **Config registry:** `getSeasonConfig(2099)` returns the mock config so Phase 2's code paths (bracket lookups, Phases 5/6) treat it like any season; `seasonConfigs` stays the list of real seasons, so nothing that lists seasons shows it.
- **Unique indexes:** `games_season_cfp_slot_uidx` is per season, `picks_user_game_uidx` per game, `score_predictions_user_season_uidx` per season, so mock rows cannot conflict with real ones. `users_name_lower_uidx` can: every mock name starts with `Mock `, and the seed refuses (rather than renames) if a non-mock user already has that name.

## Review Focus

1. A `POSTGRES_URL` that looks local but is not (`localhost.neon.tech`, a user named `localhost`, `?host=` or `?hostaddr=` overriding the host, an empty host that falls back to `PGHOST`, two hosts): refused before any connection, with the refusal message. → Task 1
2. Seed run twice, or after the tester claimed a mock player and made site picks: same counts, no duplicates, the claim kept, the season back to its starting picks. → Task 2
3. Real data next to mock data: seed and reset leave every 2024/2025/2026 row, every real user and team unchanged; a real team or user with a mock name stops the seed with a message instead of reusing it. → Task 2
4. `?year=2099` against a non-local database: not listed, and the URL falls back to the current season like any invalid year. → Task 3
5. Seed against a database without Phase 2's migration (no `cfp_slot` column) or an unreachable database: one plain message saying what to run, exit code 1, nothing half-written. → Task 2

## File Structure

| File | Responsibility |
|---|---|
| `lib/local-database.ts` (new) | Pure: is this connection string on this computer? |
| `config/seasons/mock.ts` (new) | `MOCK_SEASON`, its label, its `SeasonConfig` |
| `config/seasons/index.ts` | `getSeasonConfig` also finds the mock config; `seasonLabel` |
| `db/mock-season/build.ts` (new) | Pure: `now` + phase → the whole mock season, keyed by names |
| `db/mock-season/write.ts` (new) | Write and remove mock rows inside a transaction |
| `db/mock-season/{seed,reset}.ts` (new) | Entry points: guard, connect, run, print a summary |
| `lib/server/current-season.ts` (new) | `extraSeasons()`, `currentSeason()`: the one source of "which seasons" and "which is current" on the server |
| `lib/year.ts`, `lib/contexts/year-context.tsx`, `components/year-selector.tsx`, `app/layout.tsx` | Offer the Test season only locally |
| `package.json`, `README.md` | Scripts and how to use them |

---

### Task 1: Local-only guard, mock config and the season builder

**Files:**
- Create: `lib/local-database.ts`, `config/seasons/mock.ts`, `db/mock-season/build.ts`
- Modify: `config/seasons/index.ts`
- Test: `tests/local-database.test.ts`, `tests/mock-season.test.ts`

**Interfaces:**
- Consumes: Phase 2's `SeasonConfig`, `getSlotPointValue`, `resolveMatchups`, `validateSeasonConfig`, `seasonConfigs`.
- Produces:

```ts
// lib/local-database.ts
type LocalCheck = { ok: true } | { ok: false; reason: string };
checkLocalDatabaseUrl(url: string | undefined, env: Record<string, string | undefined>): LocalCheck
isLocalDatabaseUrl(url: string | undefined): boolean            // checkLocalDatabaseUrl(url, {}).ok
// config/seasons/mock.ts
const MOCK_SEASON = 2099;
const MOCK_SEASON_LABEL = "Test season";
const MOCK_CONFERENCE = "Mock";
const MOCK_EMAIL_DOMAIN = "mock.invalid";
const mockSeasonConfig: SeasonConfig;                           // closed: false
isMockSeason(season: number): boolean
// config/seasons/index.ts (added)
getSeasonConfig(season)                                         // unchanged signature; also returns mockSeasonConfig for 2099
seasonLabel(season: number): string                             // 2099 -> "Test season", else String(season)
// db/mock-season/build.ts
type MockPhase = "live" | "open";
type GameState = "final" | "in_progress" | "upcoming";
type MockTeam = { name: string; abbreviation: string; mascot: string; primaryColor: string; secondaryColor: string };
type MockGame = { key: string; name: string; cfpSlot: number | null; pointValue: number; gameDate: Date; state: GameState;
  home: string | null; away: string | null; homeScore: number | null; awayScore: number | null; winner: string | null };
type MockPlayer = { name: string; email: string; picks: "none" | "some" | "all" };
type MockPick = { player: string; game: string; winner: string; loser: string };   // game = MockGame.key
type MockSeason = { season: number; teams: MockTeam[]; games: MockGame[]; players: MockPlayer[];
  picks: MockPick[]; scores: { player: string; score: number }[] };
buildMockSeason(now: Date, phase: MockPhase): MockSeason
```

- [ ] **Step 1: Worktree and database** (once, from the main checkout `/Users/declanbrady/Desktop/football-pool`, after Phase 2 is on `main`)

```bash
git worktree add .worktrees/v2-mock-season -b v2-mock-season main
cd .worktrees/v2-mock-season && source ~/.nvm/nvm.sh && nvm use >/dev/null && npm ci
cp ../../.env.local .env.local
docker exec football-pool-postgres createdb -U admin fp_mock_season
docker exec -i football-pool-postgres psql -q -U admin fp_mock_season < /Users/declanbrady/Desktop/football-pool/.baseline/db.sql
sed -i '' 's#localhost:5433/verceldb#localhost:5433/fp_mock_season#g' .env.local && grep -c 'localhost:5433/fp_mock_season' .env.local
mkdir -p .baseline && npm run db:migrate
```

  The `grep -c` prints a count ≥ 1 (never the file). The database starts from the Phase 0 dump, exactly like the 4/7 plan's `fp_phase47`, so the seed is proven on that kind of database; `verceldb` is never touched. All later commands run in this worktree, against `fp_mock_season`.

- [ ] **Step 2: Write the failing guard tests** in `tests/local-database.test.ts`

```ts
const ok = (url: string | undefined, env = {}) => checkLocalDatabaseUrl(url, env).ok;

test("local hosts pass", () => {
  for (const u of ["postgres://admin:password@localhost:5433/fp", "postgresql://a:b@127.0.0.1/db", "postgres://a:b@[::1]:5432/db"])
    assert.equal(ok(u), true, u);
});

test("anything not provably on this computer is refused", () => {
  for (const u of [undefined, "", "not a url", "postgres://a:b@ep-x.neon.tech/db", "postgres://a:b@localhost.neon.tech/db",
    "postgres://localhost:pw@ep-x.neon.tech/db", "postgres://a:b@localhost/db?host=ep-x.neon.tech",
    "postgres://a:b@localhost/db?hostaddr=10.0.0.1", "postgres:///db", "postgres://a:b@localhost,ep-x.neon.tech/db",
    "mysql://a:b@localhost/db"])
    assert.equal(ok(u), false, String(u));
});

test("a deployment or production run is refused even with a local URL", () => {
  const url = "postgres://a:b@localhost:5433/db";
  assert.equal(ok(url, { VERCEL: "1" }), false);
  assert.equal(ok(url, { NODE_ENV: "production" }), false);
});

test("the reason never contains the URL", () => {
  const r = checkLocalDatabaseUrl("postgres://user:s3cret@ep-x.neon.tech/db", {});
  assert.equal(r.ok, false);
  assert.doesNotMatch(r.ok ? "" : r.reason, /s3cret|neon/);
});
```

- [ ] **Step 3: Run.** `npm test` → FAIL, cannot find `@/lib/local-database`.

- [ ] **Step 4: Implement `lib/local-database.ts`.** Parse with `new URL()`; protocol `postgres:` or `postgresql:`; `hostname` exactly `localhost`, `127.0.0.1` or `[::1]`; no `host` or `hostaddr` search param; refuse when `env.VERCEL` or `env.VERCEL_ENV` is set or `env.NODE_ENV === "production"`. A comma in the authority (multi-host) fails `new URL` or the hostname check; either is a refusal. Reasons are fixed strings (`POSTGRES_URL is not set`, `POSTGRES_URL does not point at this computer`, `this looks like a deployment`), never the URL or host.

- [ ] **Step 5: Write the failing builder tests** in `tests/mock-season.test.ts`

```ts
const NOW = new Date("2026-12-10T18:00:00Z");
const live = buildMockSeason(NOW, "live");
const open = buildMockSeason(NOW, "open");
const games = (s: MockSeason, state: GameState) => s.games.filter((g) => g.state === state);

test("the mock config is valid, is 2099, and is not a real season", () => {
  assert.deepEqual(validateSeasonConfig(mockSeasonConfig), []);
  assert.equal(getSeasonConfig(MOCK_SEASON), mockSeasonConfig);
  assert.equal(seasonConfigs.some((c) => c.season === MOCK_SEASON), false);
  assert.equal(seasonLabel(MOCK_SEASON), "Test season");
  assert.equal(seasonLabel(2025), "2025");
});

test("8 bowls and 11 CFP slots; later slots are placeholders", () => {
  for (const s of [live, open]) {
    assert.equal(s.games.length, 19);
    assert.deepEqual(s.games.filter((g) => g.cfpSlot).map((g) => g.cfpSlot), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (const g of s.games) assert.equal(g.pointValue, getSlotPointValue(g.cfpSlot));
    for (const slot of [9, 10, 11]) { const g = s.games.find((x) => x.cfpSlot === slot)!; assert.deepEqual([g.home, g.away], [null, null]); }
  }
});

test("live: games in every state, each state shaped right", () => {
  assert.deepEqual([games(live, "final").length, games(live, "in_progress").length, games(live, "upcoming").length], [7, 2, 10]);
  for (const g of games(live, "final")) { assert.ok(g.winner && g.homeScore !== null && g.awayScore !== null && g.gameDate < NOW); assert.notEqual(g.homeScore, g.awayScore); }
  for (const g of games(live, "in_progress")) { assert.equal(g.winner, null); assert.ok(g.homeScore !== null && g.gameDate < NOW); }
  for (const g of games(live, "upcoming")) { assert.equal(g.winner, null); assert.equal(g.homeScore, null); assert.ok(g.gameDate > NOW); }
  // quarterfinals know both teams once the first round is final
  for (const slot of [5, 6, 7, 8]) { const g = live.games.find((x) => x.cfpSlot === slot)!; assert.ok(g.home && g.away); }
});

test("open: nothing has kicked off; quarterfinals know only the bye team", () => {
  assert.equal(games(open, "upcoming").length, 19);
  assert.ok(open.games.every((g) => g.gameDate.getTime() >= NOW.getTime() + 24 * 3600e3));
  for (const slot of [5, 6, 7, 8]) { const g = open.games.find((x) => x.cfpSlot === slot)!; assert.ok(g.home); assert.equal(g.away, null); }
});

test("players: none, some (bowls only), all (bowls + bracket + score)", () => {
  for (const s of [live, open]) {
    const count = (p: string) => s.picks.filter((x) => x.player === p).length;
    assert.deepEqual(s.players.map((p) => [p.name, p.picks, count(p.name)]), [
      ["Mock No Picks", "none", 0], ["Mock Some Picks", "some", 8], ["Mock All Picks", "all", 19],
      ["Mock Favorite", "all", 19], ["Mock Underdog", "all", 19], ["Mock Coinflip", "all", 19]]);
    assert.deepEqual(s.scores.map((x) => x.player), ["Mock All Picks", "Mock Favorite", "Mock Underdog", "Mock Coinflip"]);
    assert.ok(s.players.every((p) => p.email.endsWith("@mock.invalid") && p.name === normalizePlayerName(p.name)));
  }
});

test("every bracket pick fits the player's own earlier picks", () => {
  const bracket = mockSeasonConfig.bracket!;
  for (const player of ["Mock All Picks", "Mock Favorite", "Mock Underdog", "Mock Coinflip"]) {
    const mine = live.picks.filter((p) => p.player === player);
    const winners = Object.fromEntries(mine.filter((p) => p.game.startsWith("cfp-")).map((p) => [Number(p.game.slice(4)), p.winner]));
    const pairs = resolveMatchups(bracket, winners);
    for (let slot = 1; slot <= 11; slot++) {
      const pick = mine.find((p) => p.game === `cfp-${slot}`)!;
      assert.deepEqual([pick.winner, pick.loser].sort(), [...pairs[slot]].sort(), `${player} slot ${slot}`);
    }
  }
});

test("live standings have a spread; the same inputs give the same season", () => {
  const correct = (p: string) => live.picks.filter((x) => x.player === p &&
    live.games.find((g) => g.key === x.game)!.winner === x.winner).length;
  assert.deepEqual(["Mock All Picks", "Mock Favorite", "Mock Underdog", "Mock Coinflip"].map(correct), [7, 4, 3, 0]);
  assert.deepEqual(buildMockSeason(NOW, "live"), live);
});

test("every team is used, named once, and in the config", () => {
  const names = live.teams.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual([...names].sort(), [...mockSeasonConfig.teams].sort());
  const used = new Set(live.games.flatMap((g) => [g.home, g.away]).filter(Boolean));
  assert.ok(names.every((n) => used.has(n)));
});
```

- [ ] **Step 6: Run.** `npm test` → FAIL, cannot find `@/config/seasons/mock`.

- [ ] **Step 7: Write `config/seasons/mock.ts`.** 28 made-up schools (12 bracket + 16 bowl teams), none sharing a name with a real FBS school (e.g. "Harbor State", "Red Mesa", "Iron Range"). Bracket: slots 1–4 two teams each (seeds 5–12), slots 5–8 a bye team first then the winner of one of 1–4 (same feed pattern as `2025.ts`), 9–10 winners of 5–8, 11 winners of 9 and 10. Names follow the real pattern with `College Football Playoff` written out (Phase 2's rule): `College Football Playoff First Round Game`, `College Football Playoff Quarterfinal at the Harbor Bowl`, … `College Football Playoff National Championship`. Bowl names are made up too (`Harbor Bowl`, …). Config kickoffs are fixed placeholders in December 2099 (the seed writes real dates to `games.game_date`; the config's are never used for locking). Top comment: "Made-up season for local testing (`npm run db:seed-mock`). Not a real season: never add it to `seasonConfigs`." In `index.ts`: `getSeasonConfig` falls back to `mockSeasonConfig` when `isMockSeason(season)`; add `seasonLabel`.

- [ ] **Step 8: Implement `buildMockSeason`** in `db/mock-season/build.ts`. Times are offsets from `now`, rounded to the hour.

| Games | `live` | `open` |
|---|---|---|
| Bowls 1–3 | final, −3 d, −2 d, −1 d | upcoming; bowls 1–8 spread from +2 d to +6 d, in order |
| Bowl 4 | in progress, −1 h, 14–10 | (as above) |
| Bowls 5–8 | upcoming, +1 d … +4 d | (as above) |
| CFP 1–4 | final, −2 d (home wins 1 and 3, away wins 2 and 4) | upcoming, +3 d; teams known |
| CFP 5 | in progress, −30 min, 7–3, teams known | upcoming, +10 d, bye team only |
| CFP 6–8 | upcoming, +1 d, +1 d, +2 d, teams known | upcoming, +10 d, +10 d, +11 d, bye team only |
| CFP 9–10 / 11 | placeholders, +7 d / +14 d | placeholders, +17 d / +24 d |

  Bowl winners in `live`: home, away, home. Final scores differ (no ties). Teams of slots 5–8 in `live` come from `resolveMatchups` with the first-round winners. Picks (same in both phases; the phase changes only games): **Mock Some Picks** picks the home team in every bowl; **Mock Favorite** the first entrant / home team everywhere; **Mock Underdog** the second entrant / away team everywhere; **Mock Coinflip** away on odd slot or bowl numbers, home on even (in `live` it gets none of the finals right, so the table has a clear last place); **Mock All Picks** the actual `live` winner where one exists, else the first entrant. CFP picks are built slot by slot from that player's own `resolveMatchups`, so `loser` is the other team of their own matchup. Scores: 45, 52, 38, 61 in player order. Team colors: distinct hex values, abbreviations 2–4 capitals, `mascot` any word.

- [ ] **Step 9: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 10: Commit** — `git add -A && git commit -m "feat: local-only guard and mock season builder"`

---

### Task 2: Seed and reset scripts

**Files:**
- Create: `db/mock-season/write.ts`, `db/mock-season/seed.ts`, `db/mock-season/reset.ts`
- Modify: `package.json`, `README.md`

**Interfaces:**
- Consumes: Task 1; Phase 2's `scoreSeasonPicks(tx, season, { onlyUnscored })`, schema tables.
- Produces:

```ts
// db/mock-season/write.ts
class MockSeedError extends Error {}                             // message is shown to the person as is
type MockSummary = { teams: number; games: number; players: number; picks: number; scores: number };
writeMockSeason(tx: Tx, data: MockSeason): Promise<MockSummary>  // Tx = the drizzle transaction type of the schema
removeMockSeason(tx: Tx): Promise<MockSummary>                   // counts of rows deleted
```

- package.json scripts:

```json
"db:seed-mock": "node --env-file-if-exists=.env.local --conditions=react-server --import tsx db/mock-season/seed.ts",
"db:reset-mock": "node --env-file-if-exists=.env.local --conditions=react-server --import tsx db/mock-season/reset.ts"
```

  `npm run db:seed-mock` seeds the `live` phase; `npm run db:seed-mock -- --open` seeds `open`. Any other argument → usage line, exit 1.

- [ ] **Step 1: Entry points.** `seed.ts` and `reset.ts` run, in this order: parse arguments; `checkLocalDatabaseUrl(process.env.POSTGRES_URL, process.env)`; on refusal print exactly

```
Stopped: the mock season only goes into a database on this computer.
POSTGRES_URL must point at localhost, 127.0.0.1 or ::1 (reason: <reason>). Nothing was changed.
```

  and exit 1. Only after the check: `await import()` the schema, `writeMockSeason`/`removeMockSeason` and `scoreSeasonPicks`, then open their own `Pool` from the checked string (never `db/db.ts`), run one `db.transaction`, print the summary (`Mock season ready: Test season (?year=2099), 19 games, 6 players, 84 picks.` / `Mock season removed: …`), end the pool. Any database error → `Couldn't write the mock season: <first line of the pg message>`; error code `42703` (undefined column) or `42P01` (undefined table) → `The database is missing Phase 2's tables. Run npm run db:migrate first.`; exit 1. The seed's last line: `If a page still shows old standings, wait 5 minutes or restart npm run dev.` (Phase 2 caches standings for 300 s and a script cannot clear that cache.)

- [ ] **Step 2: `writeMockSeason`**, in this order inside the caller's transaction:
  1. Delete picks and score predictions of season 2099, then games of season 2099 (mock users and teams stay, so a claimed mock player stays claimed).
  2. Teams: for each `MockTeam`, a row with that name and `conference = 'Mock'` is updated; a row with that name and another conference → `MockSeedError("A real team is named <name>. Rename it in config/seasons/mock.ts.")`; else insert (`division: 'Mock'`, `logoUrl: ''` so the card shows the abbreviation, `location: {}`).
  3. Users: insert by email with `onConflictDoNothing` on `users.email`, then load ids by email. A `23505` on `users_name_lower_uidx` → `MockSeedError("A real player is named <name>. Rename them or the mock player first.")`. Never set `clerk_user_id`, `is_admin` or (if 9.2 has landed) `easy_mode`.
  4. Games, picks (`source: 'csv'`, `season: 2099`, `pointsEarned: null`), score predictions (`source: 'csv'`). If Phase 3's `games.liveStatus`/`period`/`clock` columns exist in `db/schema/games.ts` when this runs, also write them: final → `completed`; in progress → `in_progress`, period 2, clock `7:42`; upcoming and placeholders → `scheduled`. If they do not exist yet, Phase 3 adds these three assignments (its plan asks for them).
  5. `scoreSeasonPicks(tx, 2099, { onlyUnscored: false })`.

  `removeMockSeason`: picks and score predictions where `season = 2099` or the user's email ends `@mock.invalid`; games of 2099; users whose email ends `@mock.invalid`; teams with `conference = 'Mock'` and a name in `mockSeasonConfig.teams` that no game references. Nothing else.

- [ ] **Step 3: Refusal checks** (no database is touched):

```bash
POSTGRES_URL='postgres://u:p@ep-x.neon.tech/db' npm run db:seed-mock; echo "exit $?"
POSTGRES_URL='postgres://u:p@localhost/db?host=ep-x.neon.tech' npm run db:reset-mock; echo "exit $?"
VERCEL=1 npm run db:seed-mock; echo "exit $?"
npm run db:seed-mock -- --bogus; echo "exit $?"
```

  Expected: the refusal (or usage) text, `exit 1` four times, and no `Mock season` line.

- [ ] **Step 4: Seed, twice, and compare.** First `docker exec football-pool-postgres pg_dump -U admin fp_mock_season > .baseline/before-mock.sql`. Save this query as `.baseline/counts.sql`:

```sql
SELECT 'games', season, count(*) FROM games GROUP BY season
UNION ALL SELECT 'picks', season, count(*) FROM picks GROUP BY season
UNION ALL SELECT 'scores', season, count(*) FROM "scorePredictions" GROUP BY season
UNION ALL SELECT 'users', NULL, count(*) FROM users
UNION ALL SELECT 'teams', NULL, count(*) FROM teams ORDER BY 1, 2;
```

  Run it (`docker exec -i football-pool-postgres psql -U admin fp_mock_season < .baseline/counts.sql > .baseline/counts-before.txt`), then `npm run db:seed-mock`, counts again, `npm run db:seed-mock` again, counts again. Expected: real seasons' rows unchanged; 2099: 19 games, 84 picks, 4 scores; after the first seed users +6 and teams +28; the two seeded runs' counts identical. In SQL: in-progress games of 2099 have `is_complete = false` and no winner; every pick on a final game has `points_earned` set, every other pick none.

- [ ] **Step 5: Claim survives a re-seed.** Browser (playwright-cli, `npm run dev`): sign in, choose "Mock No Picks" on `/welcome`. `npm run db:seed-mock -- --open` → the header still shows you as that player; `/games?year=2099` lists 19 upcoming games. Then `npm run db:reset-mock` → counts equal `.baseline/counts-before.txt` exactly, and you are back to choosing a player. If any real count differs, that is a bug: restore with `docker exec -i football-pool-postgres psql -q -U admin fp_mock_season < .baseline/before-mock.sql` (after dropping and recreating the database) and fix before going on.

- [ ] **Step 6: Collision refusals.** Insert a throwaway team with one mock team's name and `conference = 'SEC'`, run the seed → `A real team is named …`, exit 1, counts unchanged; delete that row. Same with a throwaway user named `mock coinflip ` (no email) → `A real player is named …`; delete it.

- [ ] **Step 7: README.** Section "Test season (local only)": what the two commands do; `-- --open` for testing picking (nothing has kicked off) versus the default (games final, live and upcoming, picks locked); the six players and their pick states; that you can choose a mock player on `/welcome` and that Players → Unlink frees you to choose another; that a re-seed resets the season's picks (including picks made on the site) but keeps claims; that a re-seed moves kickoff times to "now"; that the scripts refuse any non-local `POSTGRES_URL`; that the Test season shows in the year selector only when the app runs against a local database.

- [ ] **Step 8: Verify and commit.** `npm test && npm run typecheck` → pass. `git add -A && git commit -m "feat: db:seed-mock and db:reset-mock for a local test season"`

---

### Task 3: Test season in the year selector, locally only

**Files:**
- Create: `lib/server/current-season.ts`
- Modify: `lib/year.ts`, `lib/contexts/year-context.tsx`, `components/year-selector.tsx`, `app/layout.tsx`
- Test: `tests/year.test.ts`, `tests/current-season.test.ts`

**Interfaces:**
- Consumes: Phase 2 Task 11's `parseYear`, `resolveYear`, `useYearHref`; Task 1's `isLocalDatabaseUrl`, `MOCK_SEASON`, `seasonLabel`.
- Produces: `parseYear(raw, currentYear, extraSeasons: readonly number[] = [])` and `resolveYear(urlRaw, storedRaw, currentYear, extraSeasons: readonly number[] = [])`: a year in `extraSeasons` is valid like one in range. `YearProvider({ currentYear, extraSeasons, children })`. `useYear()` gains `seasons: number[]` (current season down to 2024, then the extras; Phase 3 later builds the first part from configs) and `currentYear: number`.

```ts
// lib/server/current-season.ts (server only; root layout, API routes, /continue)
extraSeasons(env = process.env): number[]   // [MOCK_SEASON] when checkLocalDatabaseUrl(env.POSTGRES_URL, env).ok, else []
currentSeason(env = process.env): number    // getBowlYear(); on a local database, POOL_CURRENT_SEASON when
                                            // parseYear(it, getBowlYear(), extraSeasons(env)) accepts it (e.g. 2099 or 2025)
```

  This is the one switch for "which season is current" in local testing (9.3's straight-to-picks, Phase 3's strip, Phase 6's home call to action). Auto-sync (Phase 3) keeps the real `getBowlYear()` and never syncs 2099.

- [ ] **Step 1: Failing tests** added to `tests/year.test.ts`: `parseYear("2099", 2026)` → null; `parseYear("2099", 2026, [2099])` → 2099; `parseYear("2098", 2026, [2099])` → null; `resolveYear("2099", null, 2026)` → `{ year: 2026, fixUrl: false }`; `resolveYear("2099", null, 2026, [2099])` → `{ year: 2099, fixUrl: false }`; `resolveYear(null, "2099", 2026, [2099])` → `{ year: 2099, fixUrl: true }`. The existing cases stay unchanged.
  `tests/current-season.test.ts` (env passed in, no process state): local URL with `POOL_CURRENT_SEASON` `"2099"` → 2099, `"2025"` → 2025, `"abc"` or `"2098"` or unset → `getBowlYear()`; a Neon URL with `"2099"` → `getBowlYear()`; `extraSeasons` → `[2099]` locally, `[]` for a Neon URL or with `VERCEL=1`.
- [ ] **Step 2: Implement** in `lib/year.ts` and `lib/server/current-season.ts`; run the tests.
- [ ] **Step 3: Wire it.** `app/layout.tsx` (server): `extraSeasons()` and `currentSeason()` passed to `YearProvider`; only the array and the number reach the client, never the URL. The provider uses `currentYear` where Phase 2 used `getBowlYear()`, passes `extraSeasons` to `resolveYear`/`parseYear` and exposes `seasons` and `currentYear`. `README.md`: `POOL_CURRENT_SEASON` (local only, ignored against a non-local database) in the Test season section. `YearSelector` renders `useYear().seasons` with `seasonLabel(y)` as each item's text, so the Test season reads "Test season", last. Its trigger width fits "Test season" without truncation at 320px.
- [ ] **Step 4: Verify.** `npm test && npm run typecheck && npm run build` → pass. Browser at 375 and 1280px with the mock season seeded: the selector lists the current season down to 2024, then "Test season"; choosing it shows the 19 games and the six players' standings (three final bowls and four final first-round games scored); then the nav keeps `?year=2099` on every page (Phase 2 Task 11). With the mock season reset, `?year=2099` still loads (empty states, no console error). The non-local case is covered by the `isLocalDatabaseUrl` and `parseYear` tests: a Neon URL gives `[]`, and `?year=2099` then resolves like `?year=1999`.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: Test season in the year selector on a local database"`

---

## Cross-phase notes

- **Phases 5 and 6 (bracket, pick on site), 9.3, 9.4:** test on the mock season. `npm run db:seed-mock -- --open` = picks open (first kickoff in 2 days, quarterfinals know only the bye team, semifinals and final are placeholders); `npm run db:seed-mock` = locked and partly played (finals, two in progress, upcoming, placeholders). Players: "Mock No Picks" (none: use it to test 9.3's straight-to-picks), "Mock Some Picks" (bowls only), four with every pick and a tiebreaker. Choose one on `/welcome`; unlink on `/admin` to switch.
- **Phase 6 lock:** must read `games.game_date`, never the config's `kickoff`: the mock config's kickoffs are fixed 2099 placeholders while the seeded games are relative to now. Site picks on the mock season are wiped by the next seed (documented in the README).
- **Phase 3 (auto-sync, live strip):** 2099 is later than `getBowlYear()`, which the Phase 3 plan already treats as "never sync" (its alternative was `closed: true`); also skip `isMockSeason(season)` explicitly. This plan merges first (execution schedule), so Phase 3's Task 3 Step 3b makes `writeMockSeason` set `liveStatus`/`period`/`clock` (Task 2 Step 2.4), so the live strip shows the two in-progress games locally.
- **Phase 6 and Phase 3:** `currentSeason()` with `POOL_CURRENT_SEASON` (Task 3, local only) makes 2099 (or 2025) the current season for 9.3 and live-strip tests; this plan does not change `getBowlYear()`.
- **4/7 plan:** `fp_phase47` (Phase 0 dump + migrate) is the kind of database Task 1 Step 1 builds, so `npm run db:seed-mock` works there as is.
- **Phase 8 email:** never send to an address ending `@mock.invalid`.
- **Any code that lists seasons** uses `seasonConfigs` (real only) or `useYear().seasons`, and shows a season with `seasonLabel(season)`.
- **9.2 (easy mode):** `writeMockSeason` never sets `easy_mode`; if the column exists, mock users get the default.
- **Shared files:** `config/seasons/index.ts`, `lib/year.ts`, `lib/contexts/year-context.tsx`, `components/year-selector.tsx`, `app/layout.tsx` (also changed by the 9.1/9.2 plan and the UI plan), `package.json`, `README.md`.

## Open questions for the owner

1. **Mock season number:** 2099, shown as "Test season". Recommended and assumed: a far-future year that no real season reaches and that sorts apart from real ones.
2. **One mock season with two phases (`--open` for picking, default for live results) instead of two mock seasons side by side.** Recommended and assumed: one, so the year selector shows a single "Test season"; switching phases is one command.
3. **The mock config file ships in the app bundle as an inert object** (Phases 5/6 look up the bracket through `getSeasonConfig`, and a pure config module cannot read the environment). No mock data, script or menu entry reaches production. Recommended and assumed: acceptable; the alternative is a separate lookup path only Phases 5/6 would know about.
4. **Fictional team names and no logos** (the card shows the abbreviation). Recommended and assumed: yes; real school names would sit next to the real 2026 teams in the shared `teams` table and confuse Update Teams.
