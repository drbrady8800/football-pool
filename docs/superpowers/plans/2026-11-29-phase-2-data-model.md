# Phase 2 — Data Model Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the CFP bracket, game values and picks explicit data: a config file per season, a slot and a point value on every game, at most one pick per player per game, one row per player (with an admin tool to merge players), players listed per season, and each player's history across seasons.

**Architecture:** Pure modules make every decision: `lib/cfp.ts` (bracket), `lib/game-sync.ts` (CFBD → rows to insert/update) and `lib/picks-import.ts` (CSV → picks + report). Thin files in `db/utils/` load rows, call the planner and write in one transaction. One migration adds columns, backfills, dedupes, merges same-named players, checks itself and adds the unique indexes. Merging exists once, as the Postgres function `merge_players` that this migration creates; the migration and the admin tool both call it, because a SQL migration cannot call TypeScript.

**Tech Stack:** Phase 0's (Node 26, Next.js 16.4, React 19.3, TypeScript 7, Tailwind 4, TanStack Query 5, Drizzle 0.45 on `pg`, csv-parse 7). No new dependencies.

**Spec:** `docs/v2-plan.md`, "Phase 2 — Data model" (2.1–2.4) and "Owner decisions"; plus, from the Phase 0 plan's "Found while planning": "Standings are empty until the first game completes → 2.4". **Amended by the owner 2026-11-29:** "Curtis are the same person, we should remove all trailing spaces"; "Pick mode should win" over the CSV; "there should be a way for me to map email / new user accounts to old user accounts"; "for them to see historical performances once people sign into the new version of the site".

**Checked on 2026-11-29** with read-only queries on the local DB: the Task 2 slot rule gives slots 1–11 once each in 2024 and 2025, and every stored CFP pick of every player fits the bracket it implies (each slot's pair is the player's own earlier winners and the byes); no duplicate (user, game) picks or (user, season) scores; no pick whose season differs from its game's; every scored pick's points equal the name rule; no null game names; no names other than CFP games match `%Semifinal%`/`%Quarterfinal%`/`%National Championship%`. One complete game, the 2025 Duke's Mayo Bowl (Mississippi State 29, Wake Forest 43), has no winner and 32 unscored picks, 19 of them on Wake Forest; it stays that way (owner). Exactly one pair of names collides after trim and case-fold: `Curtis` (32 picks and a score in 2024) and `Curtis ` (33 and a score in 2025), with no overlapping rows; no name is blank. 80 finished picks (2024: 76, 2025: 4) name a winner that did not play in the actual game, which is normal in a bracket. The migration's writes were **not** run. Production may have drifted, so Task 2 handles or rejects each of these rather than assuming them.

## Global Constraints

- "Light testing only": `node:test` via `npm test` for the pure modules only; everything else is verified by script, SQL or browser (playwright-cli skill).
- **Frontend work (owner):** implementers of UI steps invoke the `frontend-design` skill with the Skill tool before writing any UI code. Tasks 7, 8 and 9 pin the design; implement it, do not redesign. Phase 4 owns compact cards and layout.
- Out of scope: auth (Phase 1) and the early-winner rule (3.2). `winningTeamId` keeps being set from the score even when the game is not complete; keep that in one function, `winnerFromScore`, so 3.2 changes one line. Phase 1 is merged to main (89293ed, 2026-12-02) and live; its migration 0008 is in production. From Phase 1 use only: `withPublic`, `withUser`, `withAdmin`, `getViewer` (`lib/server/viewer.ts`); `listAdminPlayers`, `AdminPlayer`, `uniqueViolationResult` (`db/utils/pool-users.ts`); `users.clerkUserId`; `isUuid` (`lib/utils.ts`); `publicUserColumns`, `PublicUser` (`db/types.ts`); `errorMessage`, `apiFetch`/`ApiError` (`lib/api/client.ts`); `useAdminUsers`; `components/admin/players-section.tsx` and its Unlink; `PenCircle`; `components/auth/header-user-button.tsx`; `tests/route-access.test.ts`. Do not re-create any of them.
- Phase 1 rules that bind here: results are public (spec: no sign-in needed to view anything), so reads are `withPublic`, a player's own claim is `withSession`, writes are `withAdmin`; every handler is `export const METHOD = withX(...)` and is listed in `tests/route-access.test.ts`, whose `EXPECTED` is the authority; routes query users with `columns` first and never `from(users)` (the `standings/all` exemption in that test stays); `email`, `isAdmin`, `clerkUserId` never reach a non-admin; a linked row's `clerkUserId`, `email` and `isAdmin` move together or not at all.
- Config: "a typed config file per season … replacing the year maps in `db/consts.ts`". CSV upload is "kept as admin backup/bulk path" and becomes an upsert. **No code path may delete a pick or a score prediction** (except the migration's dedupe and `merge_players`, which logs every row it drops).
- **Site picks win.** A pick or score with `source = 'site'` is never changed by a CSV upload. Phase 6 writes `source: 'site'` on insert and on update.
- Pure modules (`lib/cfp.ts`, `lib/game-sync.ts`, `lib/picks-import.ts`, `config/seasons/*`) import from `db/` and `lib/server/` with `import type` only, and never `server-only` or `process.env`.
- A pick's teams need not be in the game actually played. No check, constraint, backfill or import rule may assume it; a pick is checked against the player's own bracket only.
- Match CSV rows to users by name, never by email. Every name that enters (CSV, Phase 1's "I'm new") goes through `normalizePlayerName`, every comparison through `playerNameKey`, both from `lib/players.ts`.
- **Final 2024 and 2025 points change only by owner decision.** Both configs are `closed: true`: sync never touches a complete game of a closed season and scores only unscored picks there. The migration changes no `pointsEarned` and no winner; merging moves picks to another row of the same person with their points.
- **Migrations:** generate with `npx drizzle-kit generate`; never hardcode a number. Vercel runs `npm run build && npm run db:migrate`. Neon preview branching is on (owner, 2026-12-02): pushes and previews migrate their own Neon branch, never production. The production migration, including the Curtis merge, runs at the production deploy after merge; the old code serves until that deploy finishes. Apart from dedupe and the player merge it must be additive, and it must work with the old code and commit all or nothing (drizzle runs all pending migrations in one transaction).
- Drizzle applies only migrations whose journal `when` is **newer than the last applied one**; an older one is skipped silently. Generate on this branch, which contains Phase 1's 0008 (the last migration). Once pushed, a migration file is never edited (its content is not rechecked); write another.
- The local DB is the only copy of the dev data, and one docker DB is shared by every worktree: every task that writes to it takes a `pg_dump` first and restores after verification. `.baseline/` is the worktree's own (gitignored); the Phase 0/1 dumps are `/Users/declanbrady/Desktop/football-pool/.baseline/{db.sql,db-phase1.sql}`. Never print or commit values from `.env.local`.
- 2 spaces, no trailing commas. Do not run `npm run prettier`. Every task ends with `npm test && npm run typecheck` passing and a commit.

## Deliberate behavior changes

Anything else that differs is a bug in this work.

1. Championship, elimination and point values come from `cfpSlot`/`pointValue`, not game names.
2. Standings list everyone with a pick in the season, at 0 points before any game completes. No crown or last-place marker while everyone is tied.
3. Update Games leaves complete games of a closed season alone and warns instead. It treats a CFBD game marked complete without two scores as not complete. It also writes a kickoff whose time changed on the same day (today: only the date is compared; the Phase 6 lock needs the time) and ignores other seasons' games. A null CFBD name keeps the stored one. Ingest Games also updates existing games.
4. Update Games also fills later CFP slots and rescores the season in one statement (closed season: only unscored picks). CSV upload rescores too (today: points stay blank until Update Games).
5. CSV upload updates instead of wiping. One bad row skips that player only. A repeated name uses the last row. A first-round pick must be one of that game's teams (today: unchecked).
6. CSV names match ignoring case and outer spaces. A site pick or score survives any upload.
7. `Curtis` and `Curtis ` become one player. The row with more picks stays, so the other row's `/leaderboard/<id>` link stops working.

## Review Focus

1. Player missing from the CSV, blank cell, or a game without a column: the stored pick stays. → Task 5
2. CFBD lists a game with one or two undecided teams ("TBD"): ignored, no row created, placeholder unchanged. → Task 4
3. A CFP game in progress with a leader: the leader is not written into the next round. → Task 4
4. Merging two players who both have picks on a game, or both have accounts: the target's pick stays and the count is shown; two accounts are refused; nobody inherits admin rights. → Tasks 2, 8
5. Season with no config, or no bracket yet (2026 until Dec 6): pages load, sync creates no mis-valued CFP games, errors say what to add. → Tasks 4, 5, 10

## File Structure

| File | Responsibility |
|---|---|
| `lib/cfp.ts` (new) | Types and pure rules of the 12-team bracket; config validation |
| `config/seasons/{2024,2025,2026,index}.ts` (new) | One typed config per season + lookup |
| `lib/game-sync.ts` (new) | Pure: config + DB games + CFBD games → inserts, updates, warnings |
| `lib/picks-import.ts` (new) | Pure: CSV rows + season data → picks, scores, report |
| `lib/admin-report.ts` (new) | Report types shared by server and admin UI |
| `db/utils/{ingest-games,ingest-picks,ingest-teams}.ts` | Load, plan, write in a transaction |
| `db/utils/score-season-picks.ts` (new) | The one statement that sets `pointsEarned` |
| `db/schema/{games,picks,scorePredictions,users,playerMerges}.ts`, one migration | Columns, checks, unique indexes, `merge_players`, its log |
| `lib/players.ts` (new) | Player name normalizer and key |
| `db/utils/merge-players.ts` (new) | Preview and run a merge through `merge_players` |
| `db/utils/season-standings.ts` (new) | Standings of one season, cached by season |
| `components/{points-marker,import-report,season-history}.tsx`, `components/admin/merge-player-dialog.tsx` (new) | UI |
| Deleted | `db/consts.ts` |

---

### Task 1: Bracket rules and season configs (2.1)

**Files:**
- Create: `lib/cfp.ts`, `config/seasons/2024.ts`, `2025.ts`, `2026.ts`, `index.ts`
- Test: `tests/cfp.test.ts`

`db/consts.ts` stays until Task 5 removes its last importer.

**Interfaces:**
- Produces from `@/lib/cfp`:

```ts
type CfpSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
type CfpRound = "first" | "quarterfinal" | "semifinal" | "championship"; // slots 1-4, 5-8, 9-10, 11
type Entrant = { team: string } | { winnerOf: CfpSlot };                  // team = CFBD school name
type BracketSlot = { slot: CfpSlot; name: string; kickoff: string; entrants: [Entrant, Entrant] }; // kickoff ISO UTC
type SeasonConfig = { season: number; closed: boolean; teams: string[]; bracket: BracketSlot[] | null };
// closed: results are final; sync does not change its complete games
const CHAMPIONSHIP_SLOT = 11;
getRound(slot: number): CfpRound
getSlotPointValue(slot: number | null): number                // 1, 2, 3, 4 by round; null -> 1
getByeTeams(bracket: BracketSlot[]): string[]                 // teams named directly in slots 5-8, in slot order
slotForMatchup(bracket: BracketSlot[], a: string, b: string): CfpSlot | null
resolveMatchups(bracket: BracketSlot[], winners: Partial<Record<number, string>>): Record<number, [string | null, string | null]>
validateSeasonConfig(config: SeasonConfig): string[]          // [] = valid
```

- Produces from `@/config/seasons`: `getSeasonConfig(season: number): SeasonConfig | null`, `seasonConfigs: SeasonConfig[]`.
- `resolveMatchups` takes winners from anywhere (real results here, a player's picks in 5.3/6, a scenario in 7.1). It does not validate them; callers check membership.

- [ ] **Step 1: Branch** — none to create: `v2-phase-2` exists and is checked out; all work happens on it.

- [ ] **Step 2: Write the failing tests** in `tests/cfp.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import * as cfp from "@/lib/cfp";
import { getSeasonConfig, seasonConfigs } from "@/config/seasons";

const b = (y: number) => getSeasonConfig(y)!.bracket!;

test("every committed season config is valid, and 2026 has no bracket yet or a valid one", () => {
  for (const c of seasonConfigs) assert.deepEqual(cfp.validateSeasonConfig(c), [], String(c.season));
  assert.equal(getSeasonConfig(1999), null);
});

test("point value and round follow the slot", () => {
  assert.deepEqual([null, 1, 4, 5, 8, 9, 10, 11].map(cfp.getSlotPointValue), [1, 1, 1, 2, 2, 3, 3, 4]);
  assert.deepEqual([4, 5, 9, 11].map(cfp.getRound), ["first", "quarterfinal", "semifinal", "championship"]);
});

test("byes", () => {
  assert.deepEqual(cfp.getByeTeams(b(2024)), ["Boise State", "Arizona State", "Oregon", "Georgia"]);
  assert.deepEqual(cfp.getByeTeams(b(2025)), ["Ohio State", "Texas Tech", "Indiana", "Georgia"]);
});

test("two bracket teams can meet in exactly one slot, in either order", () => {
  const s = (x: string, y: string) => cfp.slotForMatchup(b(2025), x, y);
  assert.deepEqual([s("Alabama", "Oklahoma"), s("Miami", "Ohio State"), s("Ole Miss", "Miami"),
    s("Indiana", "Oregon"), s("Miami", "Indiana")], [1, 5, 9, 10, 11]);
  assert.deepEqual([s("Miami", "Duke"), s("Duke", "Navy"), s("Miami", "Miami")], [null, null, null]);
});

test("matchups fill only from known winners", () => {
  const m = cfp.resolveMatchups(b(2025), { 1: "Alabama", 2: "Miami", 5: "Miami" });
  assert.deepEqual([m[1], m[5], m[7], m[8], m[9], m[11]],
    [["Oklahoma", "Alabama"], ["Ohio State", "Miami"], ["Indiana", "Alabama"], ["Georgia", null], ["Miami", null], [null, null]]);
});

const broken = (edit: (c: cfp.SeasonConfig) => void) => {
  const c = structuredClone(getSeasonConfig(2025)!);
  edit(c);
  return cfp.validateSeasonConfig(c).join("; ");
};
test("validation names the slot or team that is wrong", () => {
  assert.match(broken((c) => { c.bracket!.pop(); }), /11 slots/);
  assert.match(broken((c) => { c.bracket![8].entrants[0] = { winnerOf: 6 }; }), /slot 6/i);   // feeds two games
  assert.match(broken((c) => { c.bracket![0].entrants[0] = { team: "Oklahma" }; }), /Oklahma/); // not in teams
  assert.match(broken((c) => { c.bracket![1].entrants[0] = { team: "Oklahoma" }; }), /Oklahoma/); // in two slots
  assert.match(broken((c) => { c.bracket![3].kickoff = "Dec 20"; }), /slot 4/i);
  assert.match(broken((c) => { c.teams.push("Duke"); }), /Duke/);                                // listed twice
});
```

- [ ] **Step 3: Run.** `npm test` → FAIL, cannot find `@/lib/cfp`.

- [ ] **Step 4: Implement `lib/cfp.ts`.** `validateSeasonConfig` checks: `teams` has no duplicates or untrimmed names; if `bracket` is not null, slots 1–11 once each; slots 1–4 name two teams; 5–8 one team and one winner of 1–4; 9–10 two winners of 5–8; 11 the winners of 9 and 10; each slot 1–10 feeds exactly one game; 12 distinct teams, all in `teams`; each `kickoff` matches `/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/` and parses. `slotForMatchup`: the slot whose two entrants' reachable-team sets hold one team each.

- [ ] **Step 5: Write the configs.** `teams` for 2024 and 2025 are copied verbatim from `teamsByYear`. Brackets below; first entrant is the home team (bye team in quarterfinals). Names and kickoffs are placeholder values that CFBD later overwrites. `CFP` stands for `College Football Playoff` and must be written out.

| Slot | 2024 entrants | 2024 name, kickoff | 2025 entrants | 2025 name, kickoff |
|---|---|---|---|---|
| 1 | Notre Dame, Indiana | CFP First Round Game, 2024-12-21T01:00:00Z | Oklahoma, Alabama | CFP First Round Game, 2025-12-20T01:00:00Z |
| 2 | Penn State, SMU | same, 2024-12-21T17:00:00Z | Texas A&M, Miami | same, 2025-12-20T17:00:00Z |
| 3 | Texas, Clemson | same, 2024-12-21T21:00:00Z | Ole Miss, Tulane | same, 2025-12-20T20:30:00Z |
| 4 | Ohio State, Tennessee | same, 2024-12-22T01:00:00Z | Oregon, James Madison | same, 2025-12-21T00:30:00Z |
| 5 | Boise State, winner 2 | CFP Quarterfinal at the Vrbo Fiesta Bowl, 2025-01-01T00:30:00Z | Ohio State, winner 2 | CFP Quarterfinal at the Goodyear Cotton Bowl Classic, 2026-01-01T00:30:00Z |
| 6 | Arizona State, winner 3 | … Chick-fil-A Peach Bowl, 2025-01-01T18:00:00Z | Texas Tech, winner 4 | … Capital One Orange Bowl, 2026-01-01T17:00:00Z |
| 7 | Oregon, winner 4 | … Rose Bowl Presented by Prudential, 2025-01-01T22:00:00Z | Indiana, winner 1 | … Rose Bowl Presented by Prudential, 2026-01-01T21:00:00Z |
| 8 | Georgia, winner 1 | … Allstate Sugar Bowl, 2025-01-02T21:00:00Z | Georgia, winner 3 | … Allstate Sugar Bowl, 2026-01-02T01:00:00Z |
| 9 | winners 5, 8 | CFP Semifinal at the Capital One Orange Bowl, 2025-01-10T00:30:00Z | winners 5, 8 | CFP Semifinal at the Vrbo Fiesta Bowl, 2026-01-09T00:30:00Z |
| 10 | winners 6, 7 | CFP Semifinal at the Goodyear Cotton Bowl Classic, 2025-01-11T00:30:00Z | winners 6, 7 | CFP Semifinal at the Chick-fil-A Peach Bowl, 2026-01-10T00:30:00Z |
| 11 | winners 9, 10 | CFP National Championship Presented by AT&T, 2025-01-21T00:30:00Z | winners 9, 10 | CFP National Championship Presented by AT&T, 2026-01-20T00:30:00Z |

  In the test, `2025` slot 9 is `["Miami", null]` because slot 5 is its first entrant.
  Both have `closed: true`; games of 2025 that are still incomplete sync normally.
  `2026.ts` is `{ season: 2026, closed: false, teams: [], bracket: null }` with this comment above it: "Fill in after the CFP bracket is announced (Dec 6, 2026). teams: CFBD school names of every bowl and CFP team in the pool. bracket: copy 2025.ts; number slots 1–4 by kickoff, 5–8 by kickoff; list the bye team first in 5–8. `npm test` checks it. Bowls can be added before the bracket."

- [ ] **Step 6: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat: typed season configs and CFP bracket rules"`

---

### Task 2: Schema, migration and player names (2.1, 2.2, 2.3)

**Files:**
- Modify: `db/schema/{games,picks,scorePredictions,users,index}.ts`, `lib/access.ts`, `db/utils/pool-users.ts`
- Create: `db/schema/playerMerges.ts`, `lib/players.ts`, one generated migration, then edited
- Test: `tests/players.test.ts`, `tests/pool-users.test.ts`

**Interfaces:**
- Produces: `games.cfpSlot: number | null`, `games.pointValue: number` (default 1), unique indexes `games_season_cfp_slot_uidx` on (season, cfp_slot), `picks_user_game_uidx` on (user_id, game_id), `score_predictions_user_season_uidx` on (user_id, season), check `games_cfp_slot_range` (`cfp_slot between 1 and 11`). Also `picks.source` and `scorePredictions.source`: `text('source', { enum: ['csv', 'site'] }).notNull().default('csv')` with checks `picks_source_valid` and `score_predictions_source_valid`; unique index `users_name_lower_uidx` on `lower(btrim(name))` (`uniqueIndex(…).on(sql`…`)`); table `player_merges` (`id uuid pk`, `merged_at timestamp not null default now()`, `detail jsonb not null`), never read by the app. There is no `round` column: it follows from the slot (`getRound`).
- `pointValue` is the only source of truth from here on. It is written once, when a row is inserted or given its slot, and never recomputed, so a value edited by hand in the DB survives syncs.
- `merge_players(from_id uuid, into_id uuid) RETURNS jsonb`: raises `same_player`, `not_found` or `both_linked`; returns the `detail` it logged.
- From `@/lib/players` (pure, no imports): `normalizePlayerName(name: string): string` (outer whitespace removed, inner spacing kept), `playerNameKey(name: string): string` (normalized, lowercased).

- [ ] **Step 1: Save reference output.** Everything goes to this worktree's own `.baseline/` (gitignored; it does not exist yet, create it). Save `.baseline/standings.ts`: for 2024 and 2025, and for `{}`, `{ numGames: 1 }`, `{ numGames: 10 }`, print `computeStandings(await loadSeasonScoringData(season), options)` as indented JSON, without `userId` and with names trimmed, since the migration merges two rows (inside an async `main`, then `process.exit(0)`). Then

```bash
docker exec football-pool-postgres pg_dump -U admin verceldb > .baseline/phase2.sql
node --env-file=.env.local --conditions=react-server --import tsx .baseline/standings.ts > .baseline/standings-before.json
```

  The script bypasses HTTP, so Phase 1's sign-in does not matter. Two runs are identical.

- [ ] **Step 2: Names.** Failing test, then `lib/players.ts`:

```ts
test("names: outer whitespace goes, inner spacing and case stay; the key ignores case", () => {
  assert.equal(normalizePlayerName(" \u00a0Mary  Jo\t\n"), "Mary  Jo");
  assert.equal(normalizePlayerName("Curtis "), "Curtis");
  assert.deepEqual(["Curtis ", " CURTIS", "Mary Jo"].map(playerNameKey), ["curtis", "curtis", "mary jo"]);
  assert.equal(normalizePlayerName("   "), "");
});
```

  In Phase 1's `lib/access.ts` the one helper `key()` serves names and emails. Keep a trim-and-lowercase helper for emails only, renamed `emailKey`; wherever a name is handled use `normalizePlayerName` (to store or show) and `playerNameKey` (to compare). Player-name rules never apply to admin emails. Its tests stay unchanged and green.

  In `pool-users.ts` map `23505` on `users_name_lower_uidx` to `name_taken` in `uniqueViolationResult`, and add a case to `tests/pool-users.test.ts` next to the existing ones: an error whose cause is a `23505` on `users_name_lower_uidx` → the `name_taken` result; a `23505` on another constraint is unchanged. In `createPlayer` use `normalizePlayerName` for the stored name and `lower(btrim(name))` in the lookup, and update the comment "no unique index is possible" (the advisory lock may stay).

- [ ] **Step 3: Edit the schemas** (array-form third argument of `pgTable`), then `npx drizzle-kit generate --name cfp-slots-and-unique-picks`.

- [ ] **Step 4: Edit the generated SQL** into this order, with `--> statement-breakpoint` between statements. Add `LOCK` first so old code cannot write between dedupe and index.

```sql
LOCK TABLE "users", "games", "picks", "scorePredictions" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM picks p JOIN games g ON g.id = p.game_id WHERE g.season <> p.season) THEN
    RAISE EXCEPTION 'Phase 2 migration stopped: a pick has a different season than its game';
  END IF;
END $$;
--> statement-breakpoint
-- The slot rules below duplicate config/seasons/{2024,2025}.ts (a migration cannot import TS); change both together.
-- generated: CREATE TABLE player_merges; ADD COLUMN cfp_slot, point_value, source (twice); the three checks
--> statement-breakpoint
UPDATE games SET point_value = CASE WHEN name LIKE '%National Championship%' THEN 4
  WHEN name LIKE '%Semifinal%' THEN 3 WHEN name LIKE '%Quarterfinal%' THEN 2 ELSE 1 END;
--> statement-breakpoint
WITH c AS (
  SELECT g.id, g.season, g.home_team_id IS NOT NULL AS has_teams,
    (SELECT count(*) FROM picks p WHERE p.game_id = g.id) AS n,
    CASE
      WHEN g.name LIKE '%National Championship%' THEN 11
      WHEN g.season = 2024 AND g.name LIKE '%First Round%' THEN CASE
        WHEN 'Notre Dame' IN (h.name, a.name) THEN 1 WHEN 'Penn State' IN (h.name, a.name) THEN 2
        WHEN 'Texas' IN (h.name, a.name) THEN 3 WHEN 'Ohio State' IN (h.name, a.name) THEN 4 END
      WHEN g.season = 2025 AND g.name LIKE '%First Round%' THEN CASE
        WHEN 'Oklahoma' IN (h.name, a.name) THEN 1 WHEN 'Texas A&M' IN (h.name, a.name) THEN 2
        WHEN 'Ole Miss' IN (h.name, a.name) THEN 3 WHEN 'Oregon' IN (h.name, a.name) THEN 4 END
      WHEN g.season = 2024 AND g.name LIKE '%Quarterfinal%' THEN CASE
        WHEN g.name LIKE '%Fiesta Bowl%' THEN 5 WHEN g.name LIKE '%Peach Bowl%' THEN 6
        WHEN g.name LIKE '%Rose Bowl%' THEN 7 WHEN g.name LIKE '%Sugar Bowl%' THEN 8 END
      WHEN g.season = 2025 AND g.name LIKE '%Quarterfinal%' THEN CASE
        WHEN g.name LIKE '%Cotton Bowl%' THEN 5 WHEN g.name LIKE '%Orange Bowl%' THEN 6
        WHEN g.name LIKE '%Rose Bowl%' THEN 7 WHEN g.name LIKE '%Sugar Bowl%' THEN 8 END
      WHEN g.season = 2024 AND g.name LIKE '%Semifinal%' THEN CASE
        WHEN g.name LIKE '%Orange Bowl%' THEN 9 WHEN g.name LIKE '%Cotton Bowl%' THEN 10 END
      WHEN g.season = 2025 AND g.name LIKE '%Semifinal%' THEN CASE
        WHEN g.name LIKE '%Fiesta Bowl%' THEN 9 WHEN g.name LIKE '%Peach Bowl%' THEN 10 END
    END AS slot
  FROM games g LEFT JOIN teams h ON h.id = g.home_team_id LEFT JOIN teams a ON a.id = g.away_team_id
  WHERE g.name LIKE '%College Football Playoff%' AND g.season IN (2024, 2025)
), best AS (
  SELECT DISTINCT ON (season, slot) id, slot FROM c WHERE slot IS NOT NULL
  ORDER BY season, slot, n DESC, has_teams DESC, id
)
UPDATE games SET cfp_slot = best.slot FROM best WHERE games.id = best.id;
--> statement-breakpoint
DO $$ DECLARE bad text; BEGIN
  SELECT string_agg(season || ' has ' || n || ' of 11', ', ') INTO bad FROM (
    SELECT season, count(cfp_slot) AS n FROM games
    WHERE season IN (2024, 2025) AND name LIKE '%College Football Playoff%' GROUP BY season) s WHERE n <> 11;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Phase 2 migration stopped: CFP slots incomplete: %', bad; END IF;
  IF EXISTS (SELECT 1 FROM games g JOIN picks p ON p.game_id = g.id
             WHERE g.cfp_slot IS NULL AND g.name LIKE '%College Football Playoff%') THEN
    RAISE EXCEPTION 'Phase 2 migration stopped: a CFP game with picks has no slot'; END IF;
  IF EXISTS (SELECT 1 FROM games WHERE cfp_slot IS NOT NULL AND point_value <> CASE
      WHEN cfp_slot = 11 THEN 4 WHEN cfp_slot >= 9 THEN 3 WHEN cfp_slot >= 5 THEN 2 ELSE 1 END) THEN
    RAISE EXCEPTION 'Phase 2 migration stopped: point value does not match slot'; END IF;
END $$;
--> statement-breakpoint
DELETE FROM picks p USING (SELECT id, row_number() OVER (PARTITION BY user_id, game_id
  ORDER BY submitted_at DESC, (points_earned IS NULL), id DESC) AS rn FROM picks) d WHERE p.id = d.id AND d.rn > 1;
--> statement-breakpoint
DELETE FROM "scorePredictions" s USING (SELECT id, row_number() OVER (PARTITION BY user_id, season
  ORDER BY ctid DESC) AS rn FROM "scorePredictions") d WHERE s.id = d.id AND d.rn > 1;
--> statement-breakpoint
CREATE FUNCTION merge_players(from_id uuid, into_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE f users%ROWTYPE; t users%ROWTYPE; dropped_p jsonb; moved_p jsonb; dropped_s jsonb; moved_s jsonb; result jsonb;
BEGIN
  IF from_id = into_id THEN RAISE EXCEPTION 'same_player'; END IF;
  PERFORM 1 FROM users WHERE id IN (from_id, into_id) ORDER BY id FOR UPDATE;
  SELECT * INTO f FROM users WHERE id = from_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT * INTO t FROM users WHERE id = into_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF f.clerk_user_id IS NOT NULL AND t.clerk_user_id IS NOT NULL THEN RAISE EXCEPTION 'both_linked'; END IF;
  WITH x AS (DELETE FROM picks p USING picks k WHERE p.user_id = from_id AND k.user_id = into_id
    AND k.game_id = p.game_id RETURNING p.*) SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO dropped_p FROM x;
  WITH x AS (UPDATE picks SET user_id = into_id WHERE user_id = from_id RETURNING id, season)
    SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO moved_p FROM x;
  WITH x AS (DELETE FROM "scorePredictions" p USING "scorePredictions" k WHERE p.user_id = from_id AND k.user_id = into_id
    AND k.season = p.season RETURNING p.*) SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO dropped_s FROM x;
  WITH x AS (UPDATE "scorePredictions" SET user_id = into_id WHERE user_id = from_id RETURNING id, season)
    SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO moved_s FROM x;
  DELETE FROM users WHERE id = from_id;
  IF f.clerk_user_id IS NOT NULL THEN -- after the delete: both columns are unique
    UPDATE users SET clerk_user_id = f.clerk_user_id, email = f.email, is_admin = f.is_admin WHERE id = into_id;
  END IF;
  result := jsonb_build_object('from', to_jsonb(f), 'into', to_jsonb(t), 'movedPicks', moved_p, 'droppedPicks', dropped_p,
    'movedScores', moved_s, 'droppedScores', dropped_s);
  INSERT INTO player_merges (detail) VALUES (result);
  RETURN result;
END $$;
--> statement-breakpoint
UPDATE users SET name = btrim(name, E' \t\r\n\u00A0') WHERE name <> btrim(name, E' \t\r\n\u00A0');
--> statement-breakpoint
DO $$ DECLARE m record; BEGIN
  IF EXISTS (SELECT 1 FROM users GROUP BY lower(btrim(name)) HAVING count(clerk_user_id) > 1) THEN
    RAISE EXCEPTION 'Phase 2 migration stopped: two signed-up players share a name; unlink one on /admin first'; END IF;
  FOR m IN SELECT id, keep_id FROM (
      SELECT u.id, row_number() OVER w AS rn, first_value(u.id) OVER w AS keep_id FROM (
        SELECT users.id, lower(btrim(users.name)) AS k, users.ctid AS pos, count(p.id) AS n, min(p.submitted_at) AS first_pick
        FROM users LEFT JOIN picks p ON p.user_id = users.id GROUP BY users.id) u
      WINDOW w AS (PARTITION BY k ORDER BY n DESC, first_pick NULLS LAST, pos)) ranked WHERE rn > 1
  LOOP PERFORM merge_players(m.id, m.keep_id); END LOOP;
END $$;
--> statement-breakpoint
-- generated: the four CREATE UNIQUE INDEX statements
```

  `users` has no creation date, so "older" is the earlier first pick. Conflicts keep the kept row's value and land in `player_merges.detail` (build logs do not show notices). While the old code still serves, a CSV that spells the name `Curtis ` fails on the new name index before it deletes anything.

  The 2025 championship row (both teams null) gets slot 11 by name; its teams stay null until Task 4's sync. A failed check rolls everything back, fails the build, and leaves the old site and data untouched. A dedupe that removes rows corrects that player's total (the old code counted both).

- [ ] **Step 5: Prove it on copies.** In the same container, `createdb`, load `.baseline/phase2.sql`, then run `POSTGRES_URL=postgres://…/<copy> npx drizzle-kit migrate` (dotenv and `drizzle.config.ts` do not override a variable that is already set). Print the database name the command connected to before each run.

| Copy | Prepare | Expected |
|---|---|---|
| `p2_clean` | nothing | succeeds; 22 rows with a slot, and each slotted game's two teams equal `resolveMatchups(config, the actual winners)` for that slot (checked by script against `config/seasons/{2024,2025}.ts`); `point_value` sums 11 CFP games to 4×1+4×2+2×3+4 = 22 per season; picks still 1088 + 1056; 35 users, one `Curtis` with 65 picks and scores 58 (2024) and 37 (2025), kept row `6b742394…`; one `player_merges` row; `source` is `csv` everywhere |
| `p2_dupes` | copy one pick row with a new id and later `submitted_at`; copy one score row | succeeds; the later pick remains; one score |
| `p2_twin` | insert a second 2025 row named like the championship with no picks | succeeds; the row with 32 picks has slot 11, the twin null |
| `p2_season` | set one pick's `season` to 2024 where its game is 2025 | fails with the season message; `\d games` unchanged |
| `p2_rename` | rename the 2025 Peach semifinal to drop "Peach Bowl" | fails "2025 has 10 of 11"; nothing changed |
| `p2_conflict` | give `Curtis` a 2025 score of 99, and move one of `Curtis`'s picks onto a game `Curtis ` also picked (counts stay 32/33, so `Curtis ` is kept) | succeeds; the kept row's pick and score 37 stay; the two dropped rows are in `detail` |
| `p2_case` | insert player `OWEN ` without picks | succeeds; merged into `Owen`, name unchanged |
| `p2_account` | link `Curtis` (clerk id, email, admin), set `is_admin` on the unlinked `Curtis ` row too | succeeds; the kept row has that clerk id, email and admin. Repeat with the linked row non-admin → the kept row is not admin |
| `p2_linked` | link both Curtis rows | fails with the unlink message; nothing changed |
| `p2_empty` | no dump: all migrations from zero | succeeds |

  Run the **old** standings script against `p2_clean` (it has no new columns in its schema: use a `git worktree add <tmp>` of the pre-Task-2 commit; never `git stash`, the stash stack is shared across worktrees) → same JSON as before. Drop the copies.

- [ ] **Step 6: Apply locally** — `npm run db:migrate`, then `npx drizzle-kit check && npx drizzle-kit generate` → "No schema changes".
- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat: cfp slots, point values, unique picks and players"`

---

### Task 3: Scoring by slot and point value; standings from the first pick (2.2, 2.4)

**Files:**
- Modify: `lib/scoring.ts`, `db/utils/load-season.ts`, `app/api/standings/all/route.ts`, `db/utils/ingest-games.ts` (call site), `lib/utils.ts`, `components/leaderboard.tsx`, `app/(dashboard)/leaderboard/[userId]/page.tsx`
- Test: `tests/scoring.test.ts`

**Interfaces:**
- Produces: `ScoringGame` gains `cfpSlot: number | null; pointValue: number`. `getMaxPoints` takes `pendingPicks: { winningTeamId: string; pointValue: number }[]`. Removed: `isCfpGame(name)`, `isChampionshipGame(name)`, `getGamePointValue(name)`. All other Phase 0 exports keep their signatures. `hasSpread(standings: Standing[]): boolean` in `lib/utils.ts`.

- [ ] **Step 1: Change the tests.** In `tests/scoring.test.ts`: the `game` factory gets `cfpSlot: null, pointValue: 1`; delete the "point values" test; games built with `CHAMP` also get `cfpSlot: 11, pointValue: 4`; first-round games get `cfpSlot: 1`; `getMaxPoints` fixtures use `pointValue: 4` and `3`. Invert the existing test that asserts pending-only pickers are not listed (`tests/scoring.test.ts`, around :237-244): u2, whose picks are all pending, is now listed at 0 points. Add:

```ts
test("names never decide scoring: slot and point value do", () => {
  assert.equal(s.getChampionshipTotal([game("1", { name: CHAMP })]), null);
  assert.deepEqual(s.getEliminatedTeamIds([game("1", { name: "College Football Playoff First Round" })]), []);
  const r = s.computeStandings({
    users, games: [game("1"), game("2", { isComplete: false, winningTeamId: null, name: "Odd Bowl", pointValue: 5 })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2")], scorePredictions: []
  }, { hypothetical: { winners: { "2": "h2" } } });
  assert.equal(by(r, "u1").points, 6);
});

test("before any game completes, everyone with a pick is listed at 0 with a max", () => {
  const r = s.computeStandings({
    users: [...users, { id: "u3", name: "None" }],
    games: [game("1", { isComplete: false, winningTeamId: null, pointValue: 2 })],
    picks: [pick("u1", "1", "h1"), pick("u2", "1", "a1")], scorePredictions: []
  });
  assert.deepEqual(r.map((x) => [x.name, x.points, x.totalPicks, x.maxPoints]), [["Amy", 0, 0, 6], ["Zed", 0, 0, 6]]);
});
```

- [ ] **Step 2: Run.** `npm test` → FAIL on the two new tests (and the inverted one).
- [ ] **Step 3: Implement.** Elimination: `cfpSlot !== null`. Championship: `cfpSlot === CHAMPIONSHIP_SLOT`. `computeStandings` includes every user with ≥ 1 pick on any of `data.games` (replaces "on a counted game"). Max points and hypothetical winners use `game.pointValue`. `updatePicksPoints` in `ingest-games.ts` uses `dbGame.pointValue` until Task 4 replaces it.
- [ ] **Step 4: Leaderboard.** `hasSpread` is false when all points are equal; crown, last-place icon and the success/destructive badge need it (`isFirstPlace`/`isLastPlace` themselves do not change). The player page (`leaderboard/[userId]/page.tsx`, its `isFirst`/`isLast`) gates on the same `hasSpread`. Add to `tests/scoring.test.ts` (or beside `rankByPoints`): `hasSpread([])` and equal points → false; two different points → true. Not loading and no rows → the text `No picks for {year} yet.` instead of an endless skeleton.
- [ ] **Step 5: Verify**

```bash
npm test && npm run typecheck
node --env-file=.env.local --conditions=react-server --import tsx .baseline/standings.ts > .baseline/standings-after.json
diff .baseline/standings-before.json .baseline/standings-after.json
```

  Expected: no output. Any difference is either a player with picks but none counted under `numGames` (explain it in the commit body) or a bug. `git grep -nE "National Championship|College Football Playoff" -- '*.ts' '*.tsx' ':!tests' ':!config'` → only the import-time `ingest-*.ts` uses that Tasks 4 and 5 remove. Browser: `/leaderboard?year=2026` shows the empty text.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "refactor: score by cfp slot and point value"`

---

### Task 4: Game sync with placeholders (2.1)

**Files:**
- Create: `lib/game-sync.ts`, `lib/admin-report.ts`, `db/utils/score-season-picks.ts`
- Modify: `config/seasons/index.ts`, `db/utils/ingest-games.ts` (rewrite), `db/utils/ingest-teams.ts`, `app/api/games/route.ts`, `app/api/teams/route.ts`, `lib/api/{games,teams}.ts`, `lib/api/hooks/use-admin.ts`, `app/(dashboard)/admin/page.tsx` (types only)
- Test: `tests/game-sync.test.ts`

**Interfaces:**
- Consumes: Task 1 exports; `fetchPostseasonGames` (unchanged).
- Produces:

```ts
// lib/admin-report.ts
type AdminReport = { message: string; warnings: string[] };
type GameSyncReport = AdminReport & { inserted: number; updated: number; unchanged: number };
// lib/game-sync.ts
type SyncGame = { id: string; season: number; name: string | null; gameDate: Date; homeTeamId: string | null;
  awayTeamId: string | null; winningTeamId: string | null; homeTeamScore: number | null; awayTeamScore: number | null;
  isComplete: boolean; cfpSlot: number | null; pointValue: number };
type ApiGame = Pick<GameApiResponse, "season" | "startDate" | "completed" | "homeTeam" | "awayTeam" | "homePoints" | "awayPoints" | "notes">;
winnerFromScore(game: ApiGame, homeId: string, awayId: string): string | null // unchanged rule; 3.2 edits this
planGameSync(input: { config: SeasonConfig; teamIds: Map<string, string>; dbGames: SyncGame[]; apiGames: ApiGame[]; insert: boolean }):
  { inserts: Omit<SyncGame, "id">[]; updates: { id: string; set: Partial<SyncGame> }[]; unchanged: number; warnings: string[] }
// config/seasons/index.ts
requireSeasonConfig(season: number): SeasonConfig  // throws NoSeasonConfigError: `No config for season {season}. Add config/seasons/{season}.ts.`
// db/utils
ingestGames({ year }): Promise<GameSyncReport>   // insert: true
updateGames({ year }): Promise<GameSyncReport>   // insert: false; 3.2 calls this
scoreSeasonPicks(tx, season: number, options: { onlyUnscored: boolean }): Promise<void> // pass config.closed
// hooks/use-admin.ts
useAdminMutation<T extends { message: string }>(season: number, mutationFn: () => Promise<T>) // UseMutationResult<T, Error, void>
```

- Routes map `NoSeasonConfigError` to 400 `{ error }` with that text (Task 5's route does too). Routes respond `{ message, report }` (an admin tab loaded before the deploy still reads `message`). Wrappers return the report; team wrappers return `{ message, warnings: [] }`.

- [ ] **Step 1: Write the failing tests** in `tests/game-sync.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { planGameSync, type SyncGame } from "@/lib/game-sync";
import { getSeasonConfig } from "@/config/seasons";

const config = { ...getSeasonConfig(2025)!, closed: false };
const teamIds = new Map(config.teams.map((t) => [t, t])); // id = name
const D = "2025-12-30T18:00:00Z";
const row = (id: string, o: Partial<SyncGame> = {}): SyncGame => ({ id, season: 2025, name: "Some Bowl", gameDate: new Date(D),
  homeTeamId: null, awayTeamId: null, winningTeamId: null, homeTeamScore: null, awayTeamScore: null,
  isComplete: false, cfpSlot: null, pointValue: 1, ...o });
const api = (homeTeam: string, awayTeam: string, o: object = {}) => ({ season: 2025, startDate: D, completed: false,
  homeTeam, awayTeam, homePoints: null, awayPoints: null, notes: "College Football Playoff game", ...o }) as any;
const run = (dbGames: SyncGame[], apiGames: any[] = [], o: object = {}) =>
  planGameSync({ config, teamIds, dbGames, apiGames, insert: true, ...o });
const apply = (db: SyncGame[], p: ReturnType<typeof run>): SyncGame[] => [
  ...db.map((g) => ({ ...g, ...p.updates.find((u) => u.id === g.id)?.set })),
  ...p.inserts.map((g, i) => ({ ...g, id: `s${g.cfpSlot ?? `new${i}`}` }))];
const fresh = apply([], run([]));
const slot = (db: SyncGame[], n: number) => db.find((g) => g.cfpSlot === n)!;
const teams = (g: SyncGame) => [g.homeTeamId, g.awayTeamId];
const done = (db: SyncGame[], n: number, w: string, o: Partial<SyncGame> = {}) =>
  db.map((g) => g.cfpSlot === n ? { ...g, isComplete: true, winningTeamId: w, ...o } : g);

test("empty season: eleven placeholders with known teams, values and kickoffs", () => {
  assert.deepEqual(fresh.map((g) => g.pointValue), [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 4]);
  assert.deepEqual([1, 5, 11].map((n) => teams(slot(fresh, n))), [["Oklahoma", "Alabama"], ["Ohio State", null], [null, null]]);
  assert.equal(slot(fresh, 11).gameDate.toISOString(), "2026-01-20T00:30:00.000Z");
});
test("syncing again changes nothing", () => {
  const p = run(fresh);
  assert.deepEqual([p.inserts, p.updates, p.warnings], [[], [], []]);
});
test("a CFBD game fills the slot its teams belong to, whatever its date or name says", () => {
  const p = run(fresh, [api("Indiana", "Oregon", { startDate: "2026-01-09T00:30:00Z", notes: slot(fresh, 9).name }),
                        api("Ole Miss", "Miami", { startDate: "2026-01-09T00:30:00Z" })]);
  const db = apply(fresh, p);
  assert.equal(p.inserts.length, 0);
  assert.deepEqual([9, 10].map((n) => teams(slot(db, n))), [["Ole Miss", "Miami"], ["Indiana", "Oregon"]]);
});
test("undecided opponents are ignored", () => {
  const p = run(fresh, [api("Indiana", "TBD"), api("TBD", "TBD"), api(null as any, null as any)]);
  assert.deepEqual([p.inserts, p.updates], [[], []]);
});
test("the winner of a completed game moves on; a leader in progress does not", () => {
  const lead = fresh.map((g) => g.cfpSlot === 1 ? { ...g, winningTeamId: "Alabama", homeTeamScore: 3, awayTeamScore: 9 } : g);
  assert.deepEqual(teams(slot(apply(lead, run(lead)), 7)), ["Indiana", null]);
  const won = done(fresh, 1, "Alabama");
  assert.deepEqual(teams(slot(apply(won, run(won)), 7)), ["Indiana", "Alabama"]);
});
test("a result arriving in this sync fills the next round in the same sync", () => {
  const db = apply(fresh, run(fresh, [api("Oklahoma", "Alabama", { completed: true, homePoints: 24, awayPoints: 34 })]));
  assert.deepEqual([slot(db, 1).winningTeamId, ...teams(slot(db, 7))], ["Alabama", "Indiana", "Alabama"]);
});
test("a corrected result replaces the wrong team in an unplayed slot; home/away order alone does not", () => {
  const wrong = done(fresh, 1, "Oklahoma").map((g) => g.cfpSlot === 7 ? { ...g, homeTeamId: "Indiana", awayTeamId: "Alabama" } : g);
  assert.deepEqual(teams(slot(apply(wrong, run(wrong)), 7)), ["Indiana", "Oklahoma"]);
  const swapped = done(fresh, 1, "Alabama").map((g) => g.cfpSlot === 7 ? { ...g, homeTeamId: "Alabama", awayTeamId: "Indiana" } : g);
  assert.equal(run(swapped).updates.length, 0);
});
test("a game that contradicts a finished feeder is skipped with a warning", () => {
  const won = done(fresh, 1, "Alabama");
  const p = run(won, [api("Indiana", "Oklahoma")]);
  assert.match(p.warnings.join(), /slot 7/i);
  assert.ok(!apply(won, p).some((g) => g.cfpSlot === 7 && g.awayTeamId === "Oklahoma"));
});
test("a completed slot is never given other teams", () => {
  const db = done(fresh, 1, "Alabama", { awayTeamId: "Duke", winningTeamId: "Duke" });
  const p = run(db, [api("Oklahoma", "Alabama", { completed: true, homePoints: 1, awayPoints: 2 })]);
  assert.equal(p.updates.filter((u) => u.id === slot(db, 1).id).length, 0);
  assert.match(p.warnings.join(), /slot 1/i);
});
test("a row the old code inserted without a slot is adopted, not duplicated", () => {
  const old = row("old", { homeTeamId: "Indiana", awayTeamId: "Alabama", name: "College Football Playoff Quarterfinal" });
  const p = run([old], [api("Indiana", "Alabama")]);
  assert.equal(p.inserts.length, 10);
  assert.deepEqual([p.updates.find((u) => u.id === "old")?.set.cfpSlot, p.updates.find((u) => u.id === "old")?.set.pointValue], [7, 2]);
});
test("bowls: matched within the season only, either orientation; new ones worth 1", () => {
  const bowl = api("Navy", "Cincinnati", { notes: "Liberty Bowl" });
  const lastYear = row("ly", { season: 2024, homeTeamId: "Navy", awayTeamId: "Cincinnati" });
  const made = run([...fresh, lastYear], [bowl]).inserts;
  assert.deepEqual(made.map((g) => [g.name, g.cfpSlot, g.pointValue]), [["Liberty Bowl", null, 1]]);
  const now = row("now", { homeTeamId: "Cincinnati", awayTeamId: "Navy", name: "Liberty Bowl" });
  assert.deepEqual(run([...fresh, now], [bowl]).inserts, []);
});
test("update: same-day kickoff change is written, null notes keep the name, a hand-set value survives", () => {
  const g = row("g", { homeTeamId: "Navy", awayTeamId: "Cincinnati", name: "Liberty Bowl", pointValue: 3 });
  const [u] = run([...fresh, g], [api("Navy", "Cincinnati", { notes: null, startDate: "2025-12-30T20:00:00Z" })]).updates;
  assert.deepEqual(u, { id: "g", set: { gameDate: new Date("2025-12-30T20:00:00Z") } });
});
test("insert: false creates nothing", () => {
  assert.deepEqual(run([], [api("Navy", "Cincinnati", { notes: "Liberty Bowl" })], { insert: false }).inserts, []);
});
test("no bracket yet: bowls sync, CFP games wait with a warning", () => {
  const p = run([], [api("Navy", "Cincinnati", { notes: "Liberty Bowl" }), api("Oklahoma", "Alabama")], { config: { ...config, bracket: null } });
  assert.deepEqual(p.inserts.map((g) => g.name), ["Liberty Bowl"]);
  assert.match(p.warnings.join(), /bracket/i);
});
const mayo = row("m", { homeTeamId: "Mississippi State", awayTeamId: "Wake Forest", homeTeamScore: 29, awayTeamScore: 43, isComplete: true, name: "Duke's Mayo Bowl" });
const mayoApi = api("Mississippi State", "Wake Forest", { completed: true, homePoints: 29, awayPoints: 43, notes: "Duke's Mayo Bowl" });
test("a complete game without a winner gets one from its scores, with or without CFBD", () => {
  for (const games of [[mayoApi], []]) {
    assert.equal(run([...fresh, mayo], games).updates.find((u) => u.id === "m")?.set.winningTeamId, "Wake Forest");
  }
});
test("closed season: a complete game is reported, not changed", () => {
  const p = run([...fresh, mayo], [{ ...mayoApi, homePoints: 50 }], { config: { ...config, closed: true } });
  assert.equal(p.updates.find((u) => u.id === "m"), undefined);
  assert.match(p.warnings.join(), /Duke's Mayo Bowl/);
});
test("closed season: an unfinished game still syncs", () => {
  const p = run(fresh, [api("Oklahoma", "Alabama", { completed: true, homePoints: 24, awayPoints: 34 })], { config: { ...config, closed: true } });
  assert.equal(slot(apply(fresh, p), 1).winningTeamId, "Alabama");
});
test("complete without two scores is not complete yet", () => {
  const p = run(fresh, [api("Oklahoma", "Alabama", { completed: true, homePoints: 24 })]);
  assert.equal(slot(apply(fresh, p), 1).isComplete, false);
  assert.match(p.warnings.join(), /score/);
});
test("a config team missing from the database is named, not thrown", () => {
  const p = run(fresh, [], { teamIds: new Map([...teamIds].filter(([t]) => t !== "Navy")) });
  assert.match(p.warnings.join(), /Navy/);
});
```

- [ ] **Step 2: Run.** `npm test` → FAIL, cannot find `@/lib/game-sync`.

- [ ] **Step 3: Implement `planGameSync`.** Order: (1) rows of other seasons are dropped; (2) API games whose teams are both in `config.teams`, slotted ones first in slot order; (3) slotted: `slotForMatchup` picks the slot; row = the one with that `cfpSlot`, else an unslotted row of the season with the same two teams, else one with the same name and kickoff (adopt: set `cfpSlot` and `pointValue`), else insert; (4) bowls: unslotted row with the same two teams, else same name and kickoff, else insert; (5) if `insert`, missing slots become placeholders from config; (6) every slot that is incomplete and had no API game this run: derive teams with `resolveMatchups` from winners of **complete** slots only. If every derived team is already on the row, leave it; otherwise write both derived sides. A second API game for the same slot, and an API game named `College Football Playoff…` with no slot, are skipped with a warning; so is an unslotted CFP-named row left beside a slotted one. A complete row with two different scores and no winner gets the winner from its scores, so it can never stay unscored. `closed`: a complete row gets no update; a difference, or a missing winner, becomes a warning that names the game. A complete slot is never given other teams: an API game whose teams differ from a complete slot's row gives that row no update and a warning that names the slot. An update holds only the changed fields.

- [ ] **Step 4: Rewrite the DB side.** `ingest-games.ts`: `requireSeasonConfig(year)` (no config → `NoSeasonConfigError`, one copy of the text, 400 from both routes); fetch CFBD first, then in one `db.transaction`: load teams and season games, plan, write, `scoreSeasonPicks`. Message: `{inserted} games added, {updated} updated, {unchanged} unchanged`. `scoreSeasonPicks`: one `UPDATE picks … FROM games` setting `points_earned` to `games.point_value` or 0 for games of the season with a winner, only where it differs (`onlyUnscored`: only where `points_earned` is null). Winner and points are written in the same transaction, so one cannot land without the other. Delete `transformGameData`, `getExistingGame`, `updatePicksPoints`. `updateTeams` also inserts CFBD teams whose name is not in the table (2026 adds FBS teams; `ingestTeams` refuses a non-empty table); message `{n} teams updated, {m} added`.

- [ ] **Step 5: Run.** `npm test && npm run typecheck` → pass.

- [ ] **Step 6: Verify against CFBD** on the local DB (2025 there stopped on Jan 3, with real results still to come). If an earlier phase's browser check already ran Update Games, use a database restored from the Phase 0 dump `/Users/declanbrady/Desktop/football-pool/.baseline/db.sql` plus migrations through 0008, then this branch's, so the counts here and in Task 8 hold. `pg_dump` first (the docker DB is shared with other worktrees). Via a `.baseline/sync.ts` script or `/admin`, run `updateGames({ year: 2025 })`: slots 9–11 get their teams and results, their 96 picks are scored, no rows are added, and the Duke's Mayo Bowl is unchanged and named in a warning. Run again → 0 updated. `updateGames({ year: 2024 })` → 0 updated, no pick's points changed (compare before and after). `ingestGames({ year: 2026 })` → 0 added, no error. `ingestGames({ year: 2027 })` → the no-config error. Restore the dump.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat: sync games by bracket slot with placeholders"`

---

### Task 5: CSV upload as an upsert with a report (2.3)

**Files:**
- Create: `lib/picks-import.ts`
- Modify: `db/utils/ingest-picks.ts` (rewrite), `app/api/picks/route.ts` (POST), `lib/api/picks.ts`, `lib/admin-report.ts`
- Delete: `db/consts.ts`
- Test: `tests/picks-import.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 4 exports.
- Produces:

```ts
// lib/admin-report.ts
type PicksImportReport = AdminReport & {
  players: number; newPlayers: string[];
  added: number; unchanged: number;
  changed: { player: string; game: string; from: string; to: string }[]; // a stored csv pick or score the file replaced
  // site picks that differ from the file are kept and listed in warnings
  skipped: { row: number; player: string; reason: string }[];            // row 1 is the header
  notInFile: string[];                                                   // have picks this season; left as they are
};
// lib/picks-import.ts
class PicksImportError extends Error {}  // whole file rejected, nothing written
planPicksImport(input: {
  season: number; bracket: BracketSlot[] | null; columns: string[]; rows: Record<string, string>[];
  teams: { id: string; name: string }[]; users: { id: string; name: string }[];
  games: { id: string; cfpSlot: number | null; homeTeamId: string | null; awayTeamId: string | null }[]; // this season's
  picks: { userId: string; gameId: string; winningTeamId: string; source: "csv" | "site" }[]; // this season's
  scores: { userId: string; score: number; source: "csv" | "site" }[];                        // this season's
}): { players: { userId: string | null; name: string; score: number | null;
        picks: { gameId: string; winningTeamId: string; losingTeamId: string }[] }[]; report: PicksImportReport }
// db/utils/ingest-picks.ts
ingestPicks({ year, csvContent }): Promise<PicksImportReport>
```

- [ ] **Step 1: Write the failing tests** in `tests/picks-import.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { planPicksImport, PicksImportError } from "@/lib/picks-import";
import { getSeasonConfig } from "@/config/seasons";

const config = getSeasonConfig(2025)!;
const teams = config.teams.map((name) => ({ id: name, name }));
const games = [...config.bracket!.map((s) => ({ id: `s${s.slot}`, cfpSlot: s.slot as number | null, homeTeamId: null as string | null, awayTeamId: null as string | null })),
  { id: "bowl", cfpSlot: null, homeTeamId: "Navy", awayTeamId: "Cincinnati" }];
const BOWL = "Cincinnati vs Navy";
const cfp = ["Alabama", "Miami", "Ole Miss", "Oregon", "Miami", "Oregon", "Indiana", "Ole Miss", "Miami", "Indiana", "Indiana"];
const full = (Name: string, o: Record<string, string> = {}): Record<string, string> => ({
  Name, [BOWL]: "Navy", ...Object.fromEntries(cfp.map((t, i) => [`CFP Game ${i + 1}`, t])), Score: "50", ...o });
const run = (rows: Record<string, string>[], o: object = {}) => planPicksImport({ season: 2025, bracket: config.bracket, columns: Object.keys(rows[0] ?? { Name: "" }),
  rows, teams, users: [{ id: "amy", name: "Amy" }], games, picks: [], scores: [], ...o });
const pick = (r: ReturnType<typeof run>, gameId: string, i = 0) => r.players[i].picks.find((p) => p.gameId === gameId);

test("a full row: 12 picks, losers from the bracket, score", () => {
  const r = run([full("Amy")]);
  assert.deepEqual([r.players[0].userId, r.players[0].picks.length, r.players[0].score], ["amy", 12, 50]);
  assert.deepEqual(pick(r, "bowl"), { gameId: "bowl", winningTeamId: "Navy", losingTeamId: "Cincinnati" });
  assert.deepEqual([pick(r, "s1")!.losingTeamId, pick(r, "s5")!.losingTeamId, pick(r, "s9")!.losingTeamId, pick(r, "s11")!.losingTeamId],
    ["Oklahoma", "Ohio State", "Ole Miss", "Miami"]);
  assert.equal(r.report.added, 12);
});

test("blank cells, missing columns and missing players leave stored picks alone", () => {
  const stored = [{ userId: "amy", gameId: "bowl", winningTeamId: "Cincinnati", source: "csv" as const }, { userId: "bob", gameId: "bowl", winningTeamId: "Navy", source: "csv" as const }];
  const users = [{ id: "amy", name: "Amy" }, { id: "bob", name: "Bob" }];
  const blank = run([full("Amy", { [BOWL]: "", Score: " " })], { picks: stored, users });
  assert.deepEqual([pick(blank, "bowl"), blank.players[0].score, blank.report.changed], [undefined, null, []]);
  assert.deepEqual(blank.report.notInFile, ["Bob"]);
  assert.ok(blank.report.warnings.includes("2 blank cells ignored"));
  assert.ok(!run([full("Amy")]).report.warnings.some((w) => /blank/.test(w)));
  const { [BOWL]: _, ...noBowl } = full("Amy");
  assert.equal(pick(run([noBowl], { picks: stored, users }), "bowl"), undefined);
});

test("only-bowls files work; a partly filled bracket skips the player", () => {
  assert.equal(run([{ Name: "Amy", [BOWL]: "Navy", Score: "50" }]).players[0].picks.length, 1);
  const r = run([full("Amy", { "CFP Game 4": "" })]);
  assert.deepEqual([r.players, r.report.skipped[0].row], [[], 2]);
  assert.match(r.report.skipped[0].reason, /CFP Game 4/);
});

test("a pick that fits the player's bracket is accepted even when other teams played the game", () => {
  const played = games.map((g) => g.cfpSlot === 9 ? { ...g, homeTeamId: "Georgia", awayTeamId: "Texas A&M" } : g);
  assert.equal(pick(run([full("Amy")], { games: played }), "s9")!.winningTeamId, "Miami");
});

test("replacing a stored pick or score is reported, repeating it is not", () => {
  const r = run([full("Amy")], { picks: [{ userId: "amy", gameId: "bowl", winningTeamId: "Cincinnati", source: "csv" }, { userId: "amy", gameId: "s1", winningTeamId: "Alabama", source: "csv" }], scores: [{ userId: "amy", score: 44, source: "csv" }] });
  assert.deepEqual(r.report.changed, [{ player: "Amy", game: BOWL, from: "Cincinnati", to: "Navy" }, { player: "Amy", game: "Championship total score", from: "44", to: "50" }]);
  assert.deepEqual([r.report.unchanged, r.report.added], [1, 10]);
});

for (const [label, o, reason] of [
  ["team not in the game", { [BOWL]: "Duke" }, /Duke/],
  ["unknown team", { "CFP Game 1": "Alabam" }, /Alabam/],
  ["first-round team from another game", { "CFP Game 1": "Miami" }, /CFP Game 1/],
  ["winner the player already eliminated", { "CFP Game 11": "Oregon" }, /CFP Game 11/],
  ["score that is not a whole number", { Score: "51.5" }, /Score/],
  ["score with words", { Score: "51 points" }, /Score/]
] as [string, Record<string, string>, RegExp][]) {
  test(`bad row skips that player only: ${label}`, () => {
    const r = run([full("Amy", o), full("Zed")]);
    assert.deepEqual([r.players.map((p) => p.name), r.report.skipped.map((s) => [s.row, s.player])], [["Zed"], [[2, "Amy"]]]);
    assert.match(r.report.skipped[0].reason, reason);
  });
}

test("names match ignoring case and outer spaces; blank rows are skipped; new names are normalized", () => {
  const users = [{ id: "c1", name: "Curtis" }, { id: "amy", name: "Amy" }];
  assert.deepEqual(["Curtis", "Curtis ", "CURTIS", " amy "].map((n) => run([full(n)], { users }).players[0].userId), ["c1", "c1", "c1", "amy"]);
  assert.equal(run([full(" ")]).report.skipped[0].row, 2);
  const r = run([full(" New Guy ")]);
  assert.deepEqual([r.players[0].userId, r.players[0].name, r.report.newPlayers], [null, "New Guy", ["New Guy"]]);
});

const site = (gameId: string, winningTeamId: string) => ({ userId: "amy", gameId, winningTeamId, source: "site" as const });
test("a pick or score entered on the site is kept, and reported when the file differs", () => {
  const r = run([full("Amy")], { picks: [site("bowl", "Cincinnati")], scores: [{ userId: "amy", score: 44, source: "site" as const }] });
  assert.deepEqual([pick(r, "bowl"), r.players[0].score, r.report.changed, r.report.added], [undefined, null, [], 11]);
  assert.ok(r.report.warnings.includes("Amy, Cincinnati vs Navy: kept Cincinnati, picked on the site (file says Navy)"));
  assert.ok(r.report.warnings.includes("Amy, championship total score: kept 44, entered on the site (file says 50)"));
  assert.deepEqual(run([full("Amy")], { picks: [site("bowl", "Navy")], scores: [{ userId: "amy", score: 50, source: "site" as const }] }).report.warnings, []);
});
test("one CFP pick made on the site keeps that player's whole bracket from the file out", () => {
  const r = run([full("Amy")], { picks: [site("s1", "Oklahoma")] });
  assert.deepEqual(r.players[0].picks.map((p) => p.gameId), ["bowl"]);
  assert.ok(r.report.warnings.includes("Amy, CFP bracket: kept the picks made on the site"));
});

test("the same player twice: last row wins, with a warning, even when that row is bad", () => {
  const r = run([full("Amy"), full("amy", { [BOWL]: "Cincinnati" })]);
  assert.deepEqual([r.players.length, pick(r, "bowl")!.winningTeamId], [1, "Cincinnati"]);
  assert.match(r.report.warnings.join(), /rows 2 and 3/);
  assert.deepEqual(run([full("Amy"), full("Amy", { Score: "x" })]).players, []);
});

for (const [label, rows, o] of [
  ["no rows", [], {}],
  ["no Name column", [{ Who: "Amy", [BOWL]: "Navy" }], {}],
  ["no game columns", [{ Name: "Amy", Score: "5" }], {}],
  ["unknown team in a header", [{ Name: "Amy", "Navy vs Cincinati": "Navy" }], {}],
  ["no such game this season", [{ Name: "Amy", "Navy vs Duke": "Navy" }], {}],
  ["two columns for one game", [{ Name: "Amy", [BOWL]: "Navy", "Navy vs Cincinnati": "Navy" }], {}],
  ["a column repeated", [{ Name: "Amy", [BOWL]: "Navy" }], { columns: ["Name", BOWL, BOWL] }],
  ["ten CFP columns", [(({ "CFP Game 11": _, ...r }) => r)(full("Amy"))], {}],
  ["CFP columns without a bracket", [full("Amy")], { bracket: null }],
  ["CFP columns before the games exist", [full("Amy")], { games: games.slice(-1) }],
  ["a CFP game as a bowl column", [{ Name: "Amy", "Oklahoma vs Alabama": "Alabama" }], { games: [{ id: "s1", cfpSlot: 1, homeTeamId: "Oklahoma", awayTeamId: "Alabama" }] }]
] as [string, Record<string, string>[], object][]) {
  test(`whole file rejected: ${label}`, () => {
    assert.throws(() => run(rows, o), PicksImportError);
  });
}
```

- [ ] **Step 2: Run.** `npm test` → FAIL, cannot find `@/lib/picks-import`.

- [ ] **Step 3: Implement `planPicksImport`.** Columns: `Name`, `Score` (optional; missing → warning), `A vs B` (split on ` vs `, compare team names trimmed and case-insensitively, look up the unordered pair among `cfpSlot === null` games), `CFP Game N` (all 11 or none; `N` is the slot). Any other column → warning `Ignored column "X"`. CFP losers come from `resolveMatchups(bracket, the row's picks by slot)`; a pick outside its resolved matchup skips the player. A player needs at least one pick or a score to be listed. Score must match `/^\d{1,3}$/`. Names through `normalizePlayerName`/`playerNameKey`. Site picks are left out of `players[].picks`; if any of a player's CFP picks is a site pick, the file's CFP picks are left out as a set (a mixed bracket can contradict itself), with the warning only if any differs. One warning `{n} blank cells ignored` only when n > 0 (a file without blanks has `warnings: []`). Only `source === "site"` rows are protected; the stored rows' `source` is always given.

- [ ] **Step 4: Rewrite `ingestPicks`.** csv-parse options: `bom: true`, `skip_empty_lines: true`, and `columns` as a function that stores the trimmed headers (csv-parse drops all but the last of a repeated header, so the planner checks the stored list). `requireSeasonConfig(year)` (Task 4). `closed` → `PicksImportError`: `Season {year} is closed. Check the year selector.` (uploading this year's file while another year is selected would rewrite final results). One `db.transaction`: load (picks and scores `.for("update")`), plan, insert new users, upsert picks with `onConflictDoUpdate` on (userId, gameId) setting both teams, `pointsEarned: null` and `submittedAt: now()` with `setWhere` `picks.source = 'csv'` and either team differs, upsert scores on (userId, season) with the same source rule, then `scoreSeasonPicks`. `season` on a pick is the season of its game. Message: `{players} players imported: {added} picks added, {changed.length} changed, {unchanged} unchanged`, plus `, {n} rows skipped` when n > 0.
- [ ] **Step 5: Route and wrapper.** POST → `{ message, report }`; `PicksImportError` and `NoSeasonConfigError` → 400 `{ error: "Picks not imported", details }`; others 500 as today. `ingestPicks(file, year)` in `lib/api/picks.ts` returns `PicksImportReport`. Delete `db/consts.ts`.
- [ ] **Step 6: Verify** on the local DB (`pg_dump` first). An upload for 2025 → the closed error, nothing written. Then set `closed: false` in `2025.ts` for the rest of this step and revert it after. Write `.baseline/export-csv.ts` that prints the stored 2025 picks as an upload file (one row per player, the 22 bowl columns, 11 CFP columns, Score). Import it → 0 added, 0 changed, 0 skipped, 1056 unchanged, and standings JSON equals `.baseline/standings-after.json`. Delete one player's row, change one bowl pick of another, and import → 1 changed, 1 in `notInFile`, that player's 33 picks still there, and the changed pick's points correct at once. Set one pick's `source` to `site` and import a file that differs there → the pick keeps its team, points and `submitted_at`, and one warning names it. Temporarily throw at the end of the transaction and import again → nothing changed. Restore the dump. `git grep -n "db/consts"` → only `docs/`.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat: upsert picks from CSV with an import report"`

---

### Task 6: Players per season (2.4)

**Files:**
- Modify: `app/api/users/route.ts`, `app/api/users/[userId]/route.ts`, `app/api/picks/route.ts` (GET), `lib/api/users.ts`, `lib/api/hooks/use-users.ts`, `lib/api/query-keys.ts`, `app/(dashboard)/{page,trends/page}.tsx`, `components/points-trend.tsx`

**Interfaces:**
- Phase 1 already narrowed users and picks to `PublicUser` (`db/types.ts`); this task adds the `?year=` participant filter and the client changes only.
- Participants are **derived**: users with a pick on a game of that season. No `season_participants` table: it would need syncing with the CSV and Phase 6 for the same answer.
- Produces: `GET /api/users?year=` → `{ users: PublicUser[] }` ordered by name, (`PublicUser` exists). `getUsers(year)`, `useUsers(year)`, `queryKeys.users.list(season)` → `["users", "list", season]`; `invalidateSeason` changes its `queryKeys.users.list()` call to `{ queryKey: ["users"] }`, so every season's list is still invalidated.

- [ ] **Step 1: Server.** `db.query.users.findMany({ columns: { id: true, name: true }, where: exists(…) })`, the subquery on picks joined to games filtered by season (Phase 1's route test rejects `from(users)`); the year parsing and 400 of the other routes. The picks and single-user routes already return only `id` and `name`; leave them. `GET` stays `withPublic` (Phase 6 owns hiding picks until lock).
- [ ] **Step 2: Client.** Pass `year` at the three `useUsers()` calls. Home and trends: a selected player who is not in the current year's list counts as not selected.
- [ ] **Step 3: Verify.** SQL: 34 participants in 2024, 32 in 2025, 0 in 2026, 35 users in all. Browser: the home selector and `/trends` list 34, 32 and 0 players as the year changes, and a player only in 2024 who was selected disappears in 2025. DevTools (regression check): no `email` or `isAdmin` in `/api/users`, `/api/users/<id>` or `/api/picks`.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "feat: list players per season"`

---

### Task 7: Points marker and import report (2.2, 2.3)

**REQUIRED:** invoke the `frontend-design` skill (Skill tool) before writing code. The decisions below are final.

**Files:**
- Create: `components/points-marker.tsx`, `components/import-report.tsx`
- Modify: `components/game-card/base-game-card.tsx`, `app/(dashboard)/admin/page.tsx`

**Interfaces:**
- Consumes: `games.pointValue`, `PicksImportReport`, `GameSyncReport`.
- Produces: `<PointsMarker value={number} />` (Phase 4 reuses it on compact cards), `<ImportReport report={PicksImportReport | GameSyncReport} />`.

**Design:**
- **Points marker.** A goldenrod chip, so the three plans share one look: text `{value} pt` / `{value} pts`, 12px weight 700, `tabular-nums`, 2px 8px padding, 4px corners. Values 2–4: `--color-goldenrod` `#F4C542` with ink text (12.3:1). Value 1: transparent with 1px `border`, so bigger games stand out without a second color. It sits beside the game name on the card; the UI plan moves this same component into its compact card. `--color-goldenrod` already exists in `app/globals.css`; reuse it, do not redefine it.
- **Import report.** Left-aligned text under the Picks controls in the same card; no inner cards, stat tiles or icons. 14px body, lists with 4px gaps, 16px between sections, max 65ch, everything wraps at 375px. Sections appear only when non-empty, problems first:

| Heading (16px, weight 600) | Content |
|---|---|
| `Not imported` (in `destructive`) | `Row 7, Amy: {reason}` |
| `Changed picks` | `Amy, Cincinnati vs Navy: Cincinnati to Navy` |
| `Check these` | each warning, including site picks that were kept |
| `New players` | names, comma-separated, then `If one of these is a misspelling, merge it into the right player under Players.` |
| `Not in this file` | names, comma-separated, then `Their picks were not changed.` |

  First line, always: `report.message`. Lists over 10 items show 10 and a `Show all {n}` button (`variant="link"`), which reveals the rest. For games, only the message and `Check these`. The container is `role="status"`; after an upload focus moves to its first line (`tabIndex={-1}`). It stays until the next action or a year change. The upload button reads `Import picks` (busy: `Importing picks`), and the toast title `Picks imported`. A rejected file shows the existing error toast **and** the same text in `destructive` in the report's place, because toasts vanish.

- [ ] **Step 1: Implement both components** and place them. `BaseGameCard` renders the marker for every variant.
- [ ] **Step 2: Verify** with playwright-cli at 375px and 1280px, screenshots into `.baseline/`: `/games?year=2025` (goldenrod 2, 3, 4; outlined 1), `/leaderboard/<id>` (marker beside the game name), `/predictions` (marker clear of the selection circles). `/admin`: upload the Task 5 file (`closed: false` while testing) with one bad row, one changed pick, one differing site pick and one new name → every section, nothing overflows, focus on the message; a file without `Name` → inline error; switch year → report gone. Keyboard only: `Show all` works. Restore the DB.
- [ ] **Step 3: Commit** — `git add -A && git commit -m "feat: points marker and import report"`

---

### Task 8: "Merge into…" on /admin

**REQUIRED:** invoke `frontend-design` before the UI step; the design below is final.

**Files:**
- Create: `db/utils/merge-players.ts`, `app/api/admin/users/[userId]/merge/route.ts`, `components/admin/merge-player-dialog.tsx`, `lib/api/hooks/use-merge-players.ts`
- Modify: `components/admin/players-section.tsx`, `tests/route-access.test.ts`
- Test: `tests/merge-players.test.ts`

**Interfaces:**
- Consumes: `merge_players` (Task 2); `withAdmin`, `AdminPlayer` and the query hook of Phase 1's `lib/api/hooks/use-admin-users.ts`.
- Produces:

```ts
type MergeSummary = { from: string; into: string; accountMoves: boolean; email: string | null; picksMoved: number; picksDropped: number;
  seasons: { season: number; moved: number; dropped: number; score: "moved" | "dropped" | null }[] }; // newest first
type MergeConfirm = Omit<MergeSummary, "from" | "into">;  // the summary the admin was shown, minus the names
mergeErrorCode(error: unknown): "same_player" | "not_found" | "both_linked" | null  // pure: walks `cause` like uniqueViolationResult, reads the RAISE text
class MergeError extends Error { code: "same_player" | "not_found" | "both_linked" | "changed" }
previewMerge(fromId: string, intoId: string): Promise<MergeSummary>  // runs merge_players in a transaction and rolls it back
mergePlayers(fromId: string, intoId: string, confirm: MergeConfirm): Promise<MergeSummary>
```

- `GET /api/admin/users/[userId]/merge?into=` → `{ summary }`; `POST` with `{ into, confirm }` → `{ summary }`. `[userId]` is the player that disappears. Ids are checked with `isUuid`. Errors `{ error, code }`: 400 bad or equal ids, 404 `not_found`, 409 `both_linked` and `changed`.

- [ ] **Step 1: Failing tests.** Add `"admin/users/[userId]/merge": { GET: "withAdmin", POST: "withAdmin" }` to `EXPECTED`. In `tests/merge-players.test.ts`:

```ts
test("mergeErrorCode reads the RAISE text through Drizzle's cause chain", () => {
  const wrap = (m: string) => new Error("Failed query", { cause: new Error(m) });
  assert.deepEqual(["same_player", "not_found", "both_linked"].map((c) => mergeErrorCode(wrap(c))), ["same_player", "not_found", "both_linked"]);
  assert.equal(mergeErrorCode(new Error("not_found")), "not_found");   // not wrapped
  assert.equal(mergeErrorCode(wrap("deadlock detected")), null);
  assert.equal(mergeErrorCode("not_found"), null);                      // not an Error
});
```

  `npm test` → FAIL.
- [ ] **Step 2: Implement.** `mergePlayers` is one `db.transaction` around `select merge_players(…)`; if its summary (everything except `from`/`into`: `seasons` with moved/dropped counts and score, `accountMoves`, `email`, totals) differs in any way from `confirm`, throw `changed`, which rolls back. So the server enforces that what moves is what the admin was shown. The function's `RAISE` text arrives in `error.cause.message` (Drizzle 0.45); `mergeErrorCode` maps it to the code. No second implementation of the move in TypeScript.
- [ ] **Step 3: UI.** Every row gets a ghost `Merge into…` button before `Unlink`; both stay on the row's second line at 375px, 44px tall. It opens one `Dialog` (full width on phones, scrolls inside, left aligned):
  1. Title `Merge {from} into…`, line `Pick the player to keep.` Filter input `Find a player`, then a radio list of everyone else, 44px rows: name, `Last played {year}` muted at the right. (Phase 1's onboarding list, same pattern, without the pen circle.)
  2. After choosing, the list is replaced by plain sentences, one per line, and a `Choose someone else` link button: `2026: 41 picks and the championship score move to {into}.` / `2025: {n} picks are not used, because {into} already has picks on those games.` / `2025: {from}'s championship score is not used; {into} already has one.` / `The sign-in for {email} moves to {into}.` (`The sign-in moves to {into}.` without an email) / `No picks to move.` Last, weight 600: `{from} is removed from the pool. You can't undo this here.`
  3. `Cancel` and a `destructive` button `Merge into {into}` (busy `Merging`). It is the only color. Focus starts on `Cancel`.
  - `both_linked`: in place of the sentences, `{from} and {into} have both signed up, with different accounts. Unlink one of them, then merge.`, no merge button. `changed`: `Something changed while this was open. Check the numbers again.` above refreshed sentences, `role="alert"`.
  - Success: dialog closes, focus to the target's row, toast `{from} merged into {into}`, with the line `{n} picks were not used.` when n > 0; invalidate every query and `router.refresh()` (the admin may have merged their own row).
- [ ] **Step 4: Verify** on the local DB (`pg_dump` first), in the browser as admin at 375 and 1280px: a player created with "I'm new" (linked, 3 picks, of which 1 on a game the old player also picked) into an old unlinked player → dialog says 2 move, 1 not used, sign-in moves; afterwards the account opens the pool as the old player without onboarding, history included, and `player_merges` holds the dropped row. An unlinked target with `is_admin = true` → not admin after a non-admin account moves in. Both linked → refused, nothing changed. Add a pick for the source between dialog and click → `changed`. Two merges of one source in parallel → one 404. Preview alone changes nothing (compare `pg_dump`). As a player both methods → 403. Keyboard only. Restore the dump.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: merge players in admin"`

---

### Task 9: Player history

**REQUIRED:** invoke `frontend-design` before the UI steps; the design below is final.

**Files:**
- Create: `db/utils/season-standings.ts`, `app/api/users/[userId]/history/route.ts`, `components/season-history.tsx`
- Modify: `lib/scoring.ts`, `components/leaderboard.tsx`, `lib/api/users.ts`, `lib/api/hooks/use-users.ts`, `lib/api/query-keys.ts`, `app/(dashboard)/leaderboard/[userId]/page.tsx`, `components/auth/header-user-button.tsx`, `app/api/{games,picks,admin/users/[userId]/merge}/route.ts`, `tests/route-access.test.ts`
- Test: `tests/scoring.test.ts`

**Interfaces:**
- Produces:

```ts
// lib/scoring.ts
rankByPoints(standings: { userId: string; points: number }[]): Record<string, { rank: number; tied: boolean }>
formatOrdinal(n: number): string
// db/utils/season-standings.ts
seasonTag(season: number): string        // `standings-${season}`
getSeasonStandings(season: number): Promise<{ started: boolean; finished: boolean;
  standings: { userId: string; points: number; predictionPoints: number; maxPoints: number | null }[] }>
// GET /api/users/[userId]/history -> { history: SeasonHistory[] }, newest first; withPublic (results are public, and the section renders on the public player page)
type SeasonHistory = { season: number; points: number; rank: number | null; tied: boolean; players: number;
  maxPoints: number | null; predictionPoints: number };
// hooks: useUserHistory(userId); key queryKeys.users.history(userId) -> ["users", userId, "history"]
```

- [ ] **Step 1: Failing tests.** Add `"users/[userId]/history": { GET: "withPublic" }` to `EXPECTED`, and to `tests/scoring.test.ts`:

```ts
test("rank: players with equal points share it and the next rank is skipped, like the leaderboard", () => {
  const r = s.rankByPoints([["a", 9], ["b", 7], ["c", 7], ["d", 5]].map(([userId, points]) => ({ userId, points }) as { userId: string; points: number }));
  assert.deepEqual(r, { a: { rank: 1, tied: false }, b: { rank: 2, tied: true }, c: { rank: 2, tied: true }, d: { rank: 4, tied: false } });
  assert.deepEqual(s.rankByPoints([]), {});
});
test("ordinals", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 111].map(s.formatOrdinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "111th"]);
});
```

- [ ] **Step 2: Run** `npm test` → FAIL. Implement both, and make `leaderboard.tsx` take its total-points rank from `rankByPoints`, so the two pages cannot disagree. Like today, the tiebreaker orders equal points but does not split the rank.
- [ ] **Step 3: `getSeasonStandings`.** `unstable_cache` (Cache Components is off, so not `use cache`) around `loadSeasonScoringData` + `computeStandings`, key `["season-standings", String(season)]`, `tags: [seasonTag(season)]`, `revalidate: 300` for changes made outside the app. `started` = any game complete; `finished` = the championship (`cfpSlot === 11`) complete; `maxPoints` is null when finished. Route handlers that write call `revalidateTag(seasonTag(season), { expire: 0 })` after the write commits: games POST/PUT, picks POST, and the merge for each season in its summary. The calls sit in the routes, not in `db/utils`, so scripts still run.
- [ ] **Step 4: Route.** `withPublic`. Non-UUID (`isUuid`) → 400 (a bad id is a request error, as in unlink and merge); unknown player → 404; seasons = distinct seasons of the player's picks' games; `rank` is null until the season has started. No names, emails or picks in the response.
- [ ] **Step 5: History section.** `<SeasonHistory userId year />` between the player page's heading card content and the picks, with `id="history"` and `scroll-mt-20`, rendered for every year, including one without picks. The heading falls back to the player's name from `useUserById`, and the empty picks text becomes `No picks for {year} yet.`
  - Heading `History` (16px, weight 600), then one 44px row per season, newest first, 1px `border` between rows, no cards or badges: year (muted, `tabular-nums`), then the finish in weight 600, `3rd of 34` or `Tied 3rd of 34`, then 14px `41 points, 3 from the tiebreaker` (no tiebreaker part when 0) or, unfinished, `18 points, up to 41 possible`; not started, `Not started` in place of the finish. At 375px the points go under the finish, the year stays left.
  - The row is a link to `/leaderboard/{userId}?year={season}`; the season on screen has `aria-current="page"` and weight 700 on its year, and is not a link.
  - The one flourish: Phase 1's `PenCircle` around `1st` in the newest finished season the player won outright or tied, static (`delayMs={0} durationMs={0}`). Nobody else gets a mark; ranks near the bottom get no joke here.
  - Loading: two skeleton rows. No seasons: `No seasons yet. Their first one will show up here.` (own page: `Your first one will show up here.`). Error: `Couldn't load the history. Reload the page to try again.`
- [ ] **Step 6: Entry point.** In `HeaderUserButton` (it already gets `playerId` from the dashboard layout's viewer; the layout needs no change) add a second `UserButton.Link` in `UserButton.MenuItems`, beside "Your picks": label `My history`, `labelIcon` lucide `History`, `href` `/leaderboard/{playerId}#history`. Clerk's docs do not say whether a hash survives; if it does not, use a `UserButton.Action` with `router.push`. The avatar box and skeleton do not change.
- [ ] **Step 7: Verify** in the browser at 375 and 1280px: `Curtis` lists 2025 and 2024; a 2024-only player lists one; rank, points and player count of both seasons equal the leaderboard's, also for a tied player and the winner; clicking a season changes the year and the picks. `My history` from `/games` lands on the section, with 2026 selected and no picks. Update Games in `/admin` → the next load shows new values (no stale rank). A second player opens someone else's history; signed out → 200 with the same rows (the menu link stays signed-in only). Merge two players → both seasons in the target's history at once.
- [ ] **Step 8: Commit** — `git add -A && git commit -m "feat: player history across seasons"`

---

### Task 10: README and release

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README.** "New season": edit `config/seasons/{year}.ts` and register it in `index.ts`, `npm test`, deploy, then Update Teams → Ingest Games (creates bowls and 11 placeholders; run again as bowls appear) → Update Games fills results and later rounds. "Admin workflow": CSV upload adds and changes picks and never removes any; columns `Name`, `A vs B`, `CFP Game 1`–`11` (the config's slot numbers), `Score`; blank cells keep what is stored; a pick or score entered on the site is never replaced, and the report lists it under "Check these". Players: names ignore case and outer spaces; someone who signed up as new but has old picks is fixed with Players → Merge into… (what moves, what is dropped, that it cannot be undone there, and that `player_merges` keeps the dropped rows). Delete the "CSV upload replaces" warning. "Scoring": values live in `games.point_value`.
- [ ] **Step 2: Verify.** `npm test && npm run typecheck && npm run build` → pass. Browser: every route with `?year=2024`, `2025`, `2026` and `2027` loads without a console error.
- [ ] **Step 3: Commit** — `git add -A && git commit -m "docs: season setup and CSV upload"`
- [ ] **Step 4: Owner release steps**, copied into the PR description:
  1. Pushes and previews never touch production (Neon preview branching is on). **Right before merge:** take a Neon backup branch of production, and run the four read-only checks below in the Neon console. The first three must return no rows; the fourth lists the players the migration will merge (today: `curtis`, 2, at most 1 linked). If check 4 shows `count(clerk_user_id) > 1` for a name (two accounts claimed both rows, possible now that Phase 1 is live), unlink one of those rows on /admin first; the migration would otherwise abort the deploy (safe, but blocks the release). For anything else unexpected, stop and look first: the migration would drop duplicate rows, have to choose between two CFP rows, or merge people you did not expect.
  2. The production migration, including the Curtis merge, runs at the production deploy after merge. From merge until that deploy finishes, upload no CSV: the old upload deletes the season's picks before inserting, and a duplicate name would now make the insert fail.
  3. After deploy: open the 2025 leaderboard; it equals the one before, apart from Curtis being one player. Run Update Games for 2025 only if games there are unfinished; it does not change complete games.

```sql
SELECT p.* FROM picks p JOIN games g ON g.id = p.game_id WHERE g.season <> p.season;
SELECT user_id, game_id, count(*) FROM picks GROUP BY 1, 2 HAVING count(*) > 1;
SELECT season, count(*) FROM games WHERE name LIKE '%College Football Playoff%' GROUP BY 1 HAVING count(*) <> 11;
SELECT lower(btrim(name)), count(*), count(clerk_user_id) FROM users GROUP BY 1 HAVING count(*) > 1;
```

---

### Task 11: The selected year sticks across pages and redirects (owner, 2026-12-02; spec 3.1)

Today the year lives only in `?year=` (`lib/contexts/year-context.tsx`); any link or redirect without it falls back to `getBowlYear()`. Owner: "when you select a year in the top bar … that is kept as the year for all pages through redirects."

**Files:**
- Create: `lib/year.ts` (pure, no imports except `import type`), `tests/year.test.ts`
- Modify: `lib/contexts/year-context.tsx`, `components/year-selector.tsx`, and every internal link, `router.push`/`replace` and redirect target in `app/` and `components/` (nav, breadcrumbs, cards, leaderboard rows, `/welcome` and its return, header Sign in, admin, the history and merge UI from Tasks 8–9, and the "My history" `UserButton.Link` in `HeaderUserButton`)

**Interfaces:**
- Produces: `parseYear(raw: string | null | undefined, currentYear: number): number | null` — an integer string from 2024 to `currentYear` inclusive, else null (`"abc"`, `"2023"`, `"2025.5"`, `" 2025"`, out of range → null).
- Produces: `resolveYear(urlRaw: string | null, storedRaw: string | null, currentYear: number): { year: number; fixUrl: boolean }` — valid URL year wins (`fixUrl` false); else a valid stored year (`fixUrl` true when it differs from `currentYear`); else `currentYear` (`fixUrl` false).
- Produces: `withYear(href: string, year: number): string` — internal hrefs only (start with a single `/`): sets or replaces `year`, keeps the path, other query params and `#hash`; anything else (`//x`, `https://…`, `mailto:`) unchanged.
- Produces: `useYearHref(): (href: string) => string` from the year context, and `YEAR_STORAGE_KEY = "fp:year"`.

- [ ] **Step 1: Tests** in `tests/year.test.ts`: the `parseYear` cases above; `resolveYear` URL beats stored, invalid URL falls to stored, invalid stored falls to current, stored equal to current gives `fixUrl` false; `withYear("/games", 2024)` → `/games?year=2024`; `withYear("/leaderboard/abc?tab=x#history", 2024)` → `/leaderboard/abc?tab=x&year=2024#history`; an existing `year=2025` is replaced, not duplicated; `"//evil.com"` and `"https://x.com/a"` unchanged.
- [ ] **Step 2: Implement `lib/year.ts`**, run the tests.
- [ ] **Step 3: Provider.** `YearProvider` uses `resolveYear(searchParams.get("year"), sessionStorage[YEAR_STORAGE_KEY], getBowlYear())`; `setYear` writes sessionStorage then pushes `?year=`; when `fixUrl`, `router.replace` the current path with the stored year (once, no loop, no scroll). A valid URL year (shared link, back/forward) also updates storage. Read storage only on the client (no hydration mismatch: render the URL/current year first, then correct in an effect). sessionStorage is per tab, so a new tab or a new visit starts at the current season.
- [ ] **Step 4: Links and redirects.** Every internal link and navigation goes through `useYearHref()` (or `withYear` where a hook cannot run). Server redirects (`redirect()` in layouts/pages, Clerk `afterSignOutUrl`) may stay bare: the provider restores the year from storage on arrival. `signInHref`/`safeReturnPath` already keep the query; check the returned URL still has `year`.
- [ ] **Step 5: Verify** in the browser (playwright-cli) at 375 and 1280px with 2024 selected: click every nav item, breadcrumb, a game card, a leaderboard row, a player's history season, the "My history" menu link, then back → 2024 everywhere and the selector shows 2024; Sign in from the header and return (2024); sign out (lands on `/` with 2024); open `/admin` as a non-admin and `/welcome` while linked (redirects keep 2024); a fresh tab opens on the current season; `?year=abc` and `?year=1999` load the current/stored season without a console error.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: keep the selected year across pages and redirects"`

---

### Task 12: No winner until the game is final (spec 3.2; moved here from the Phase 3 plan, 2026-12-02)

**Files:**
- Modify: `lib/game-sync.ts` (the API-game winner in `planGameSync` only), `db/utils/score-season-picks.ts`

- Test: `tests/game-sync.test.ts`

**Interfaces:**
- Consumes: Task 4 `planGameSync`, its test helpers (`run`, `apply`, `fresh`, `slot`, `api`).
- Produces: no winner unless CFBD says `completed` and the points are two different numbers. As built in Task 4 (`57f7aec`), `winnerFromScore(game: Pick<ApiGame, "homePoints" | "awayPoints">, homeId: string | null, awayId: string | null): string | null` only compares points and is also used for complete DB games, so keep its signature and change only the API-game call in `planGameSync` to `api.completed && scored ? winnerFromScore(…) : null`. `scoreSeasonPicks(tx, season, { onlyUnscored })` keeps its signature; it scores only games with `is_complete AND winning_team_id IS NOT NULL`, and when `onlyUnscored` is false it also sets `points_earned = NULL` on picks of the season's games that are not complete or have no winner (only where not already null).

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
- [ ] **Step 5: Verify on the own DB** (`pg_dump` first, the shared local DB; restore afterwards). In psql: pick one incomplete 2025 game, set one of its picks' `points_earned` to its `point_value`. Run `.baseline/score.ts` (calls `db.transaction((tx) => scoreSeasonPicks(tx, 2025, { onlyUnscored: false }))`) → that pick's `points_earned` is NULL; `SELECT game_id, sum(points_earned) … GROUP BY 1` for complete games is identical before and after. The winner-clearing path is covered by the unit tests here and exercised end to end by Phase 3. Restore the dump.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "fix: no winner or points until a game is final"`

---

## Found while planning, left for later phases

- Anything that writes results or picks (3.2's sync, Phase 6's pick form) calls `revalidateTag(seasonTag(season), { expire: 0 })`; Phase 6 also writes `source: 'site'` → 3.2, 6
- Auto-sync must not change closed seasons; `closed` already makes `updateGames` safe there → 3.2
- CFBD has no id column on `games`; matching is by team pair within the season. The `/scoreboard` mapping can use the same pair → 3.3
- The year selector lists years by date, not by config → 3.1
- `max points` counts a pick whose team cannot reach its slot → 7.2 (`resolveMatchups` is ready for it)
- `GET /api/games/[gameId]` and the pages treat `homeTeam`/`awayTeam` as non-null; a half-known slot works today only through `?? genericTeam` → Phase 5

## Cross-phase notes

- **Phase 1 plan:** its "I'm new" rule and name comparisons use `normalizePlayerName` and `playerNameKey` from `lib/players.ts`. Whichever phase runs first creates that file; it has no imports, so `lib/access.ts` ("no imports except `import type`") needs that one exception. Its line "merging the `Curtis`/`Curtis ` rows (… leaves them as two users)" and the "existing duplicates rule out a unique index on names" reason are out of date: this phase merges them and adds the index. Its advisory lock may stay.
- **UI plan:** keeps `<SeasonHistory>` as a section of the player page; the goldenrod rule is respected (history uses none). `rankByPoints` stays the leaderboard's rank source.

## Open questions for the owner

1. ~~Repair the Duke's Mayo Bowl?~~ Owner, 2026-11-29: no ("this is a local db so no need to fix old scores"). Final 2024 and 2025 points stay as they are; `closed` keeps sync from touching them.
2. ~~Preview database?~~ Resolved 2026-12-02: Neon preview branching is on for the integration (PR #3's preview ran on its own branch), so pushes and previews never migrate production; the production migration runs at the production deploy after merge (Task 10 Step 4). Production, read through its own API on 2026-11-29: 36 users, none with email or admin, one name with a trailing space, 2024 and 2025 complete, no finished game without a winner (the Duke's Mayo gap is local only).
3. ~~`Curtis` / `Curtis `?~~ Owner, 2026-11-29: the same person; trimmed and merged by the migration.
4. ~~CSV or site pick?~~ Owner, 2026-11-29: the site pick wins.
5. **Who fills in `2026.ts` after Dec 6?** Recommended: send the bracket and bowl list to Claude as a small follow-up; `npm test` catches typos. Assumed: not part of this phase.
6. **Merging two players who each filled part of one bracket** can leave picks that contradict each other (a later-round pick of a team the target's own pick eliminated). Recommended and assumed: follow your rule pick by pick (target's pick stays, the rest moves) and fix the rest by hand; the dialog's "not used" count is the hint. It cannot happen when both filled the whole bracket or played different seasons.
7. **Two accounts already on both `Curtis` rows when this deploys?** Phase 1 is live, so it can happen before Phase 2 ships. Decided (owner, 2026-12-02): keep the migration abort; Task 10 Step 4 has the owner run check 4 right before merge and unlink one row if `count(clerk_user_id) > 1`.
