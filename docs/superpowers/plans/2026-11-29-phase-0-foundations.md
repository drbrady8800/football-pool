# Phase 0 — Foundations & Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move to current versions of everything (Node, Next, React, TypeScript, Tailwind, libraries), put scoring in one pure module, data fetching behind one helper and TanStack Query, the CFBD key on the server only, and remove template leftovers, without changing what players see.

**Architecture:** `lib/scoring.ts` holds every scoring rule as pure functions over plain rows. `db/utils/load-season.ts` is the only place that reads those rows, so standings routes become load → compute → respond. On the client, `apiFetch` + a query-key factory sit under the existing hooks, and effects that fetch or derive state are replaced by queries and `useMemo`.

**Tech Stack (after Tasks 3–4):** Node 26, Next.js 16.4 App Router (Turbopack), React 19.3, TypeScript 7, Tailwind 4.3, TanStack Query 5, Drizzle 0.45 on `pg`, Recharts 3. Tests: Node's built-in runner through `tsx` (the only added tool).

**Spec:** `docs/v2-plan.md`, section "Phase 0 — Foundations & cleanup" (0.1–0.5), plus the owner's 2026-11-29 request: "bump dependencies as part of this work to the latest and greatest, including the base versions".

**Trialed on 2026-11-29** on a scratch copy of the repo: with Task 3's fixes the versions below build and typecheck on Node 26.3, every route returns 200 from the server, and every Task 1 baseline response is byte-identical on the `pg` driver. Shortcuts taken there, so still to prove: `chart.tsx` and `ingest-picks.ts` had type checking off, `db` was typed `any`, nothing was opened in a browser, and `pg` was not run against Neon.

## Global Constraints

- "Light testing only — verify in the browser (playwright-cli skill), no big test suite." Unit tests cover only `lib/scoring.ts`, `apiFetch`, the CFBD key check and the game-card display function.
- "Treat this as a v2.0: clean up freely, don't preserve template cruft."
- `lib/scoring.ts` must be "usable both server and client": no imports from `db/` except `import type`, no `server-only`, no `process.env`.
- Out of scope here: the logic in `middleware.ts` (1.1; Task 3 only renames it to `proxy.ts`), write-route auth (Phase 1), migrations or schema (Phase 2), early-winner bug in `transformGameData` (3.2), `query-provider.tsx` defaults (wait for live scores), compact cards (4.3).
- Code style per `package.json`: 2 spaces, no trailing commas. Do not run `npm run prettier`; it rewrites the whole repo.
- Frontend work (anything that changes components, pages or styles) starts by invoking the `frontend-design` skill (owner, 2026-11-29). In this phase it guides fidelity and any new UI element (error states, alerts); it is not license to restyle existing screens, which Phase 4 does.
- Never print or commit values from `.env.local`.
- Every task ends with `npx tsc --noEmit` exiting 0 (it does today). After Task 3 run `npm run build` first; it generates the route types.
- Use Node 26 from Task 3 on (`nvm use`); this machine's non-interactive shells default to Node 20.
- Docker may be started whenever needed (owner approved).

## Deliberate behavior changes

Anything else that differs from the Task 1 baseline is a bug in this work.

1. An exact tiebreaker guess reports `predictionDifference: 0`. Today `difference || 100` turns 0 into 100, so a perfect guess **loses** the tiebreak.
2. Equal points and equal difference order by name (today: arbitrary SQL order).
3. A completed CFP game with no winner eliminates nobody (today: both teams).
4. Hypothetical standings ignore predictions for games that are already complete (today: counted twice), and `totalPicks` there counts every predicted game.
5. `/predictions` stops looping. Its effect depends on the mutation object, which changes on every call, so one click re-fires it indefinitely. The list also stops flashing a skeleton on each click.
6. Hypothetical standings without a predicted total use the real championship total once that game is complete (today: no tiebreak points, so the projection falls below the leaderboard). A `null` total counts as missing.
7. `POST /api/standings` answers 200 where the old code crashed with 500: no predictions, game ids that are not UUIDs, or no counted picks. `GET /api/standings/all` returns `[]` instead of crashing when a finished championship has no counted rows; `numGames` is read with `Number()` (only positive numbers limit).

## Review Focus

1. Exact tiebreaker guess (difference 0): ranks first among equal points. → Task 5
2. Deploy before the renamed key exists in Vercel: the error names `CFBD_API_KEY`, not a bare "Unauthorized". → Task 1
3. Error response that is not JSON (Vercel timeout page): the user sees the fallback message, not "Unexpected token <". → Task 7
4. Game with a null name or null teams (TBD CFP slots): scoring neither throws nor awards. → Task 5
5. Year switched on `/predictions` with picks selected: old-year predictions do not carry over. → Task 8 (browser)

## File Structure

| File | Responsibility |
|---|---|
| `lib/scoring.ts` (new) | All scoring rules, pure |
| `db/utils/load-season.ts` (new) | Read one season's users, games, picks, score predictions |
| `lib/server/cfbd.ts` (moved from `lib/api/external.ts`) | CFBD client, server-only |
| `lib/api/client.ts` (new) | `apiFetch`, `ApiError` |
| `lib/api/query-keys.ts` (new) | Query keys + season invalidation |
| `lib/api/hooks/use-admin.ts` (new) | Admin mutation with toast + invalidation |
| `components/game-card/*` (split) | Base / Player / Pickable / Info / Skeleton / display-game |
| `tests/*.test.ts` (new) | The four small test files |
| `.nvmrc`, `proxy.ts` (renamed from `middleware.ts`) | Node version; same middleware logic |
| `db/db.ts` | One typed `pg` driver for every environment (Task 6) |
| Deleted | `db/utils/get-prediction-points.ts`, `lib/api/hooks/use-external.ts`, `components/game-card.tsx`, `components/icons.tsx`, `app/(dashboard)/{actions.ts,search.tsx,user.tsx}` |

---

### Task 1: Baseline, test runner, CFBD server-only (0.2)

**Files:**
- Create: `lib/server/cfbd.ts` (via `git mv lib/api/external.ts`), `tests/cfbd.test.ts`
- Modify: `package.json`, `.gitignore`, `.env.example`, `.env.local`, `db/utils/ingest-games.ts:1,11,182-185`, `db/utils/ingest-teams.ts:2,7`
- Delete: `lib/api/hooks/use-external.ts`

**Interfaces:**
- Produces: `npm test`; `.baseline/` for Task 6; `fetchPostseasonGames(year)`, `fetchTeams(year)`, `GameApiResponse`, `TeamApiResponse` from `@/lib/server/cfbd`, signatures unchanged.

- [ ] **Step 1: Branch and commit the docs**

```bash
git switch -c v2-phase-0 && git add docs && git commit -m "docs: add v2 plan and phase 0 plan"
```

- [ ] **Step 2: Capture the baseline from the untouched code**

Start Docker (`open -a Docker`), `npm run db:run`, then `npm run dev`. Add `.baseline/` to `.gitignore` (it holds players' names). Save this as `.baseline/capture.sh` and run `sh .baseline/capture.sh .baseline/before`:

```bash
mkdir -p "$1"; B=http://localhost:3000/api
for y in 2024 2025; do
  for q in "" "&numGames=1" "&numGames=10" "&numGames=99"; do
    curl -s "$B/standings?year=$y$q" | jq -S '.standings |= sort_by(.userId)' > "$1/standings-$y$q.json"
  done
  curl -s "$B/standings/all?year=$y" | jq -S . > "$1/chart-$y.json"
  P=$(curl -s "$B/games?year=$y" | jq -c '[.games[]|select((.isComplete|not) and .homeTeamId)]|sort_by(.id)[:3]|map({(.id):.homeTeamId})|add // {}')
  [ "$P" != "{}" ] && curl -s -XPOST "$B/standings" -d "{\"year\":$y,\"predictions\":$P,\"totalScorePrediction\":50}" | jq -S '.standings |= sort_by(.userId)' > "$1/hypo-$y.json"
done; wc -c "$1"/*
```

Expected: 11 files, none empty (checked 2026-11-29: the local DB holds both seasons, and 2025 has 3 unfinished games, one with TBD teams). Two runs in a row are identical. Never point `.env.local` at production.

- [ ] **Step 3: Add the test runner**

`npm i -D tsx@4`, and add scripts `"test": "node --conditions=react-server --import tsx --test tests/*.test.ts"` and `"typecheck": "tsc --noEmit"`. The condition lets tests import `server-only` modules.

- [ ] **Step 4: Write the failing test** in `tests/cfbd.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { fetchPostseasonGames } from "@/lib/server/cfbd";

test("missing key fails with the variable's name, without calling CFBD", async (t) => {
  delete process.env.CFBD_API_KEY;
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response("[]"));
  await assert.rejects(fetchPostseasonGames(2025), /CFBD_API_KEY is not set/);
  assert.equal(fetchMock.mock.callCount(), 0);
});
```

- [ ] **Step 5: Run it.** `npm test` → FAIL, cannot find `@/lib/server/cfbd`.

- [ ] **Step 6: Move and lock down the client**

`git mv lib/api/external.ts lib/server/cfbd.ts`. Add `import "server-only"`. Replace the module constants with one private `cfbdGet<T>(path: string): Promise<T>` that reads `CFBD_API_KEY` (required) and `CFBD_API_URL` (default `https://api.collegefootballdata.com`) **at call time**; both fetchers use it. Update the two ingest imports, delete `use-external.ts`, and remove the Duke `console.log` block (the only uncommitted change) and both unused `node-fetch` imports. Rename the two variables in `.env.local` with `sed -i ''` (keys only). In `.env.example` add `CFBD_API_KEY=`, `CFBD_API_URL=https://api.collegefootballdata.com`, `NEXT_PUBLIC_VERCEL_ENV=development`, and put the missing newline after `AUTH_GITHUB_SECRET=`.

- [ ] **Step 7: Verify**

`npm test && npm run typecheck && npm run build` → all pass.
`git grep -n NEXT_PUBLIC_COLLEGE` → matches only in `docs/`.
On `/admin`, "Update Teams" → success toast (proves the renamed key works).

- [ ] **Step 8: Commit** — `git add -A && git commit -m "fix: make CFBD access server-only, add test runner"`

**Owner action before this deploys:** add `CFBD_API_KEY` and `CFBD_API_URL` in Vercel (all environments); delete the two `NEXT_PUBLIC_COLLEGE_FOOTBALL_*` variables after the deploy. Rotating the key looks unnecessary: it is absent from git history and from a fresh local client build.

---

### Task 2: Dead code and typos (0.3)

**Files:**
- Delete: `app/(dashboard)/actions.ts`, `app/(dashboard)/search.tsx`, `app/(dashboard)/user.tsx` (Clerk's `<UserButton/>` replaces it), `components/icons.tsx` (no importers once `search.tsx` is gone)
- Modify: `package.json`, `app/login/page.tsx:18`, `components/card-header-link.tsx`, `components/games-list.tsx`, `components/points-trend.tsx`, `app/(dashboard)/page.tsx`

**Interfaces:**
- Produces: `CardHeaderWithLink` (default export, same props); `PointsTrend` prop `miniature?: boolean`.

- [ ] **Step 1: Delete the four files**; remove the `deploy` script; `npm uninstall node-fetch prop-types` (neither is imported).
- [ ] **Step 2: Rename** `CarderHeaderWithLink` → `CardHeaderWithLink` and `miniture` → `miniature` everywhere, including the props interface.
- [ ] **Step 3: Login copy** becomes exactly `Sign in with GitHub to continue.`
- [ ] **Step 4: Verify.** `git grep -nE "Carder|miniture|VercelLogo|node-fetch|This demo" -- ':!docs' ':!package-lock.json'` → no output. `npm run typecheck && npm run build` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "chore: remove template dead code and fix typos"`

---

### Task 3: Runtime and framework upgrade (owner request)

**Files:**
- Create: `.nvmrc`
- Modify: `package.json`, `tsconfig.json`, `app/api/{games/[gameId],users/[userId]}/route.ts`, `app/(dashboard)/{games/[gameId],leaderboard/[userId]}/page.tsx`, `components/ui/{toaster,chart}.tsx`, `components/dashboard-breadcrumbs.tsx`, `db/utils/ingest-picks.ts`
- Rename: `middleware.ts` → `proxy.ts`

**Interfaces:**
- Produces: dynamic segments receive `params: Promise<{…}>` (routes `await params`; client pages `React.use(params)`).

- [ ] **Step 1: Screenshot the old UI** with playwright-cli into `.baseline/shots-before/`: `/`, `/games`, one `/games/<id>`, `/leaderboard`, one `/leaderboard/<id>`, `/trends`, `/predictions`, `/admin`, `/login`, each at 375px and 1280px with `?year=2025`. Tasks 4 and 9 compare against these.
- [ ] **Step 2: Node 26** (Vercel's default; it no longer lists 20). `.nvmrc` contains `26`; `package.json` gets `"engines": { "node": "26.x" }`. `nvm install 26 && nvm use`.
- [ ] **Step 3: Packages**

```bash
npm rm lodash @types/lodash zod drizzle-zod shadcn   # unused, or one call to capitalize; run the shadcn CLI with npx
npm i next@latest react@latest react-dom@latest next-auth@beta @tanstack/react-query@latest drizzle-orm@latest pg@latest \
  csv-parse@latest dotenv@latest date-fns@latest d3-scale-chromatic@latest recharts@latest lucide-react@latest cmdk@latest \
  class-variance-authority@latest clsx@latest @vercel/analytics@latest \
  @radix-ui/react-{avatar,checkbox,dialog,dropdown-menu,label,select,separator,slot,tabs,toast,tooltip}@latest
npm i -D typescript@latest @types/node@latest @types/react@latest @types/react-dom@latest @types/pg@latest \
  @types/d3-scale-chromatic@latest drizzle-kit@latest prettier@latest
npm audit fix
```

  `next-auth` must use `@beta`: its `latest` tag is v4, a downgrade from the v5 this app uses. `ERESOLVE overriding peer dependency` warnings appear mid-install; `npm ls --depth=0` must end with no `invalid` or `UNMET`. Leave `@vercel/postgres` and `@neondatabase/serverless` for Task 6 and Tailwind packages for Task 4. `npm audit` may still list 4 moderate issues from drizzle-kit's dev-only esbuild; do not `--force`.

- [ ] **Step 4: Fix what the new majors break** (the complete list from the trial)
  - `tsconfig.json`: delete `baseUrl` (removed in TS 7), `"moduleResolution": "bundler"`. Accept the edits `next build` makes to `jsx` and `include`.
  - `toaster.tsx`: import from `@/hooks/use-toast` (relied on `baseUrl`).
  - Two API routes: `{ params }: { params: Promise<{ … }> }` and `await`. Two client pages: the same type with `React.use(params)`. **tsc does not flag the pages**; unfixed, they break at runtime.
  - `middleware.ts` → `git mv` to `proxy.ts`, rename the function to `proxy`, delete `runtime: 'nodejs'` from `config` (always Node now). No logic changes.
  - `ingest-picks.ts:113`: `parse` returns `unknown` rows in csv-parse 7; annotate the result as `Record<string, string>[]`.
  - `chart.tsx`: `npx shadcn@latest add chart --overwrite` for Recharts 3 typings, then check that `points-trend.tsx` still compiles. If the CLI also rewrites other files, revert those.
  - `dashboard-breadcrumbs.tsx`: local one-line `capitalize` instead of lodash.
- [ ] **Step 5: Verify**

```bash
npm run build && npm run typecheck && npm test
sh .baseline/capture.sh .baseline/upgraded && diff -ru .baseline/before .baseline/upgraded   # no output
npx drizzle-kit check && npx drizzle-kit generate   # "No schema changes", no new files
npm run db:migrate   # local DB; no-op
```

  Browser: both dynamic pages load; `/trends` draws its lines and tooltip; `/admin` CSV upload works (csv-parse major). **Upload replaces the season's picks**: first `docker exec football-pool-postgres pg_dump -U admin verceldb > .baseline/db.sql`, and restore it afterwards.

- [ ] **Step 6: Commit** — `git add -A && git commit -m "chore: upgrade to Node 26, Next 16, React 19, TypeScript 7"`

**Owner action before deploy:** set the Vercel project's Node.js version to 26.x (the `engines` field also enforces it).

---

### Task 4: Tailwind 4 (owner request)

Separate from Task 3 because its risk is visual: no type or API check can catch it.

**Files:**
- Modify: `package.json`, `postcss.config.js`, `app/globals.css`, `components.json`, about 20 component files (by codemod)
- Delete: `tailwind.config.ts`

- [ ] **Step 1: Run the codemod** on a clean tree: `npx @tailwindcss/upgrade@latest`. In the trial it finished cleanly, moved the config into `globals.css`, and replaced `autoprefixer` with `@tailwindcss/postcss`.
- [ ] **Step 2: Finish by hand.** `npm i tailwind-merge@latest`. Replace `tailwindcss-animate` with `tw-animate-css` (`npm rm` / `npm i -D`, and `@import "tw-animate-css";` in `globals.css` in place of the `@plugin` line). In `components.json` set `tailwind.config` to `""`. Check that the `success` color and the `container` settings (centered, 2rem padding, 1400px) survived in `globals.css`.
- [ ] **Step 3: Verify.** `npm run build && npm run typecheck` → pass. Retake the Task 3 screenshots into `.baseline/shots-after/` and compare each pair: same layout, borders, rings, shadows, radii and colors. Open the mobile menu, a select, the year selector, the multi-select and a toast, and check that they animate. Fix differences; do not redesign (Phase 4 does).
- [ ] **Step 4: Commit** — `git add -A && git commit -m "chore: upgrade to Tailwind 4"`

---

### Task 5: Pure scoring module (0.4)

**Files:**
- Create: `lib/scoring.ts`
- Test: `tests/scoring.test.ts`

Old implementations stay in place until Task 6.

**Interfaces:**
- Consumes: `Standing`, `Prediction` (`{ userId; score }`) from `@/lib/types`.
- Produces, all exported from `lib/scoring.ts`:

```ts
type ScoringUser = { id: string; name: string };
type ScoringGame = {
  id: string; name: string | null; gameDate: Date | string; isComplete: boolean;
  homeTeamId: string | null; awayTeamId: string | null; winningTeamId: string | null;
  homeTeamScore: number | null; awayTeamScore: number | null;
};
type ScoringPick = { userId: string; gameId: string; winningTeamId: string; pointsEarned: number | null };
type SeasonScoringData = {
  users: ScoringUser[]; games: ScoringGame[]; picks: ScoringPick[]; scorePredictions: Prediction[];
};
type TiebreakResult = { points: number; difference: number };
type Hypothetical = { winners: Record<string, string>; totalScore?: number }; // gameId -> teamId

const CFP_GAME_COUNT = 11;
const TIEBREAK_MAX_POINTS = 4;
const NO_PREDICTION_DIFFERENCE = 100;

isCfpGame(name: string | null): boolean            // includes "College Football Playoff"
isChampionshipGame(name: string | null): boolean   // includes "National Championship"
getGamePointValue(name: string | null): number     // Championship 4, Semifinal 3, Quarterfinal 2, else 1
getEliminatedTeamIds(games: ScoringGame[]): string[]
getChampionshipTotal(games: ScoringGame[]): number | null   // null until that game is complete
getTiebreakResults(predictions: Prediction[], actualTotal: number): Record<string, TiebreakResult>
getMaxPoints(args: { currentPoints: number; pendingPicks: { winningTeamId: string; gameName: string | null }[]; eliminatedTeamIds: string[] }): number
compareStandings(a: Standing, b: Standing): number
computeStandings(data: SeasonScoringData, options?: { numGames?: number; hypothetical?: Hypothetical }): Standing[]
```

- [ ] **Step 1: Write the failing tests** in `tests/scoring.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import * as s from "@/lib/scoring";

const game = (id: string, o: Partial<s.ScoringGame> = {}): s.ScoringGame => ({
  id, name: "Some Bowl", gameDate: `2025-12-${id.padStart(2, "0")}T18:00:00Z`, isComplete: true,
  homeTeamId: `h${id}`, awayTeamId: `a${id}`, winningTeamId: `h${id}`,
  homeTeamScore: 20, awayTeamScore: 10, ...o
});
const pick = (userId: string, gameId: string, winningTeamId: string, pointsEarned: number | null = null) =>
  ({ userId, gameId, winningTeamId, pointsEarned });
const users = [{ id: "u1", name: "Zed" }, { id: "u2", name: "Amy" }];
const CHAMP = "College Football Playoff National Championship";
const by = (r: ReturnType<typeof s.computeStandings>, id: string) => r.find((x) => x.userId === id)!;

test("point values", () => {
  assert.deepEqual([CHAMP, "CFP Semifinal", "CFP Quarterfinal", "Gator Bowl", null].map(s.getGamePointValue), [4, 3, 2, 1, 1]);
});

test("eliminated: only losers of completed CFP games; null names, teams and winners are safe", () => {
  const n = "College Football Playoff First Round";
  assert.deepEqual(s.getEliminatedTeamIds([
    game("1", { name: n }), game("2"), game("3", { name: null }),
    game("4", { name: n, isComplete: false }), game("5", { name: n, winningTeamId: null }),
    game("6", { name: n, awayTeamId: null })
  ]), ["a1"]);
});

test("tiebreak tiers: closest 4 (shared), within 5 → 3, within 10 → 2, else 0", () => {
  const r = s.getTiebreakResults(
    [["a", 52], ["b", 48], ["c", 55], ["d", 60], ["e", 61]].map(([userId, score]) => ({ userId, score }) as { userId: string; score: number }), 50);
  assert.deepEqual(["a", "b", "c", "d", "e"].map((k) => r[k].points), [4, 4, 3, 2, 0]);
  assert.equal(r.c.difference, 5);
  assert.deepEqual(s.getTiebreakResults([], 50), {});
});

test("championship total is null until complete", () => {
  assert.equal(s.getChampionshipTotal([game("1", { name: CHAMP, isComplete: false })]), null);
  assert.equal(s.getChampionshipTotal([game("1", { name: CHAMP })]), 30);
});

test("max points: pending live picks, plus 4 until all 11 CFP games are decided", () => {
  const pendingPicks = [{ winningTeamId: "x", gameName: CHAMP }, { winningTeamId: "dead", gameName: "CFP Semifinal" }];
  assert.equal(s.getMaxPoints({ currentPoints: 10, pendingPicks, eliminatedTeamIds: ["dead"] }), 18);
  assert.equal(s.getMaxPoints({ currentPoints: 10, pendingPicks: [], eliminatedTeamIds: Array.from({ length: 11 }, (_, i) => `t${i}`) }), 10);
});

test("standings: stored points, pending max, other-season picks ignored, pickless users omitted", () => {
  const r = s.computeStandings({
    users: [...users, { id: "u3", name: "None" }],
    games: [game("1"), game("2", { isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2"), pick("u2", "1", "a1", 0), pick("u2", "old", "x", 4)],
    scorePredictions: []
  });
  assert.deepEqual(r.map((x) => [x.userId, x.points, x.totalPicks, x.maxPoints, x.predictionDifference]),
    [["u1", 1, 1, 6, 100], ["u2", 0, 1, 4, 100]]);
});

test("an exact tiebreaker guess wins the tie; a full tie orders by name", () => {
  const data = {
    users, games: [game("1", { name: CHAMP }), game("2")],
    picks: [pick("u1", "1", "h1", 4), pick("u2", "1", "h1", 4), pick("u2", "2", "a2", 0)],
    scorePredictions: [{ userId: "u1", score: 30 }]
  };
  const r = s.computeStandings(data);
  assert.deepEqual([r[0].userId, r[0].points, r[0].predictionPoints, r[0].predictionDifference], ["u1", 8, 4, 0]);
  const equal = (userId: string, name: string, predictionDifference: number) =>
    ({ userId, name, points: 5, totalPicks: 1, predictionPoints: 0, predictionDifference });
  assert.ok(s.compareStandings(equal("u1", "Zed", 0), equal("u2", "Amy", 3)) < 0);
  assert.ok(s.compareStandings(equal("u1", "Zed", 3), equal("u2", "Amy", 3)) > 0);
});

test("numGames counts the first N completed games; later completed games become pending", () => {
  const data = {
    users, games: [game("1"), game("2"), game("3")],
    picks: ["1", "2", "3"].map((g) => pick("u1", g, `h${g}`, 1)), scorePredictions: []
  };
  const one = by(s.computeStandings(data, { numGames: 1 }), "u1");
  assert.deepEqual([one.points, one.maxPoints], [1, 7]);
  assert.equal(by(s.computeStandings(data, { numGames: 99 }), "u1").points, 3);
});

test("hypothetical: adds pending winners, ignores completed games, applies totalScore, omits maxPoints", () => {
  const r = by(s.computeStandings({
    users, games: [game("1"), game("2", { name: CHAMP, isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2")],
    scorePredictions: [{ userId: "u1", score: 44 }]
  }, { hypothetical: { winners: { "1": "h1", "2": "h2" }, totalScore: 50 } }), "u1");
  assert.deepEqual([r.points, r.totalPicks, r.predictionPoints, r.maxPoints], [9, 2, 4, undefined]);
});
```

- [ ] **Step 2: Run.** `npm test` → FAIL, cannot find `@/lib/scoring`.

- [ ] **Step 3: Implement `lib/scoring.ts`.** Rules the signatures do not settle:
  - A team is eliminated when its game is a completed CFP game, `winningTeamId` is non-null, and the team's id is non-null and differs from it.
  - `computeStandings` drops picks whose `gameId` is not in `data.games`, and includes only users with ≥ 1 pick on a *counted* game.
  - No `numGames`, or no completed games: counted = completed, pending = not completed. Otherwise cutoff = date of the last of the first N completed games (by date) + 1000 ms; counted = completed and date ≤ cutoff, pending = date ≥ cutoff. Compare with `new Date(x).getTime()`.
  - `points` = Σ `Number(pointsEarned) || 0` over counted picks, + for each hypothetical winner on an incomplete game, `getGamePointValue(name)` if the user's pick matches, + tiebreak points. Each such game the user has a pick on adds 1 to `totalPicks`.
  - Tiebreak total = `hypothetical?.totalScore ?? getChampionshipTotal(games)`; null → no tiebreak points. Use `??`, never `||`, for `predictionDifference`.
  - Sort with `compareStandings`: points desc, `predictionDifference` asc, name (`localeCompare`).

- [ ] **Step 4: Run.** `npm test && npm run typecheck` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add pure scoring module"`

---

### Task 6: Thin standings routes on the scoring module (0.4)

**Files:**
- Create: `db/utils/load-season.ts`
- Modify: `db/db.ts`, `package.json`, `app/api/standings/route.ts` (341 LOC → under 90), `app/api/standings/all/route.ts:9,99-113`, `lib/utils.ts:51-82`, `db/utils/ingest-games.ts` (import)
- Delete: `db/utils/get-prediction-points.ts`

**Interfaces:**
- Consumes: Task 5 exports.
- Produces: `loadSeasonScoringData(season: number): Promise<SeasonScoringData>`. Request and response shapes of `GET`/`POST /api/standings` and `GET /api/standings/all` are unchanged.

- [ ] **Step 1: Implement `loadSeasonScoringData`.** Four queries in one `Promise.all`, selecting only the `SeasonScoringData` columns: all users; games by `season`; picks inner-joined to games where `games.season = season` (not `picks.season`, which today's query does not use either); scorePredictions by `season`.
- [ ] **Step 2: Rewrite `app/api/standings/route.ts`.** GET → `computeStandings(data, { numGames })`. POST → `computeStandings(data, { hypothetical: { winners: predictions, totalScore: totalScorePrediction } })`, parsing the body's `year` with `Number()`. Keep the 400 `Invalid year parameter` and both 500 messages verbatim.
- [ ] **Step 3: `standings/all`:** keep the cumulative SQL. Replace `calculatePredictionPoints` with `getChampionshipTotal` + `getTiebreakResults`; the "Tie Breaker" row adds `results[userId].points` and skips users absent from the last row (today: `NaN`).
- [ ] **Step 4: Remove the old copies.** Delete `get-prediction-points.ts`; delete `getGamePointValue`/`getMaxPoints` and the now-unused `PickWithGameTeamUser` import from `lib/utils.ts`; point `ingest-games.ts` at `@/lib/scoring`.
- [ ] **Step 5: One typed driver.** `@vercel/postgres` is deprecated, and today's `require`-based switch leaves `db` typed `any` and production on a driver that local runs never exercise. Replace `db/db.ts` with a `pg` `Pool` on `POSTGRES_URL` and `drizzle(pool, { schema })` from `drizzle-orm/node-postgres` (drop the dotenv call; Next loads `.env.local`). `npm rm @vercel/postgres @neondatabase/serverless`; make sure `pg` is in `dependencies`. `pg` also gives 2.3 the transactions it needs. In the trial, typing `db` flagged only the two standings routes and the removed `node-fetch` imports; in `all/route.ts` drop the hand-written `GameResult` annotation.
- [ ] **Step 6: Compare with the baseline** (same DB, no admin actions since Task 1 other than "Update Teams")

```bash
npm test && npm run typecheck && sh .baseline/capture.sh .baseline/after && diff -ru .baseline/before .baseline/after
```

Expected: no differences except items 1–4 of "Deliberate behavior changes" and dropped `NaN`/null tie-breaker cells. Explain every differing line in the commit body; an unexplained one is a bug. (Spec 7.2's doubt about the nested `where`: Drizzle 0.31 and 0.45 return the same `maxPoints`, and the values are too low for the filter to have been ignored, so the old numbers are a valid reference.)

- [ ] **Step 7: Commit** — `git add -A && git commit -m "refactor: compute standings through lib/scoring, single pg driver"`

**Owner check before merging:** open a Vercel preview deployment and load `/leaderboard`. It is the first time `pg` talks to Neon. This phase adds no migrations, so the build's `db:migrate` changes nothing. If `POSTGRES_URL` lacks `sslmode=require`, add it in Vercel.

---

### Task 7: `apiFetch` and query keys (0.1)

**Files:**
- Create: `lib/api/client.ts`, `lib/api/query-keys.ts`, `tests/api-client.test.ts`
- Modify: `lib/api/{games,picks,standings,teams,users}.ts`, `lib/api/hooks/use-{games,picks,standings,users}.ts`

**Interfaces:**
- Produces:

```ts
// client.ts
class ApiError extends Error { status: number }
type ApiFetchOptions = {
  method?: "GET" | "POST" | "PUT";
  query?: Record<string, string | number | null | undefined>; // null/undefined omitted
  json?: unknown;
  body?: FormData;
  errorMessage: string;
};
apiFetch<T>(path: `/${string}`, options: ApiFetchOptions): Promise<T>

// query-keys.ts
queryKeys.games.list(season)            // ["games", season]
queryKeys.games.detail(season, gameId)  // ["games", season, gameId]
queryKeys.picks.list(season, { gameId?, userId? })  // ["picks", season, filters]
queryKeys.standings.list(season, numGames?)         // ["standings", season, "list", numGames ?? null]
queryKeys.standings.chart(season)                   // ["standings", season, "chart"]
queryKeys.standings.hypothetical(season, winners, totalScore?) // ["standings", season, "hypothetical", winners, totalScore ?? null]
queryKeys.users.list()                  // ["users"]
queryKeys.users.detail(userId)          // ["users", userId]
invalidateSeason(client: QueryClient, season: number): Promise<void>
// invalidates ["games", season], ["picks", season], ["standings", season], ["users"]

// hooks/use-games.ts
useEliminatedTeams(year: number) // data: string[]
```

Users are not season-keyed because `/api/users` is not season-scoped until 2.4.

- [ ] **Step 1: Write the failing tests** in `tests/api-client.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { apiFetch, ApiError } from "@/lib/api/client";

const reply = (t: any, body: string, status = 200) =>
  t.mock.method(globalThis, "fetch", async () => new Response(body, { status })).mock;

test("builds the query, skipping empty values, and returns JSON", async (t) => {
  const m = reply(t, '{"games":[]}');
  assert.deepEqual(await apiFetch("/games", { query: { year: 2025, x: undefined, y: null }, errorMessage: "no" }), { games: [] });
  assert.match(String(m.calls[0].arguments[0]), /\/api\/games\?year=2025$/);
});

test("json sets the content type; FormData does not", async (t) => {
  const m = reply(t, "{}");
  await apiFetch("/standings", { method: "POST", json: { a: 1 }, errorMessage: "no" });
  await apiFetch("/picks", { method: "POST", body: new FormData(), errorMessage: "no" });
  assert.equal(new Headers(m.calls[0].arguments[1].headers).get("content-type"), "application/json");
  assert.equal(new Headers(m.calls[1].arguments[1].headers).get("content-type"), null);
});

for (const [label, body, expected] of [
  ["details first", '{"error":"E","details":"D"}', "D"],
  ["then error", '{"error":"E"}', "E"],
  ["fallback for HTML", "<html>504</html>", "Failed to load games"],
  ["fallback for JSON null", "null", "Failed to load games"]
]) {
  test(`error message: ${label}`, async (t) => {
    reply(t, body, 504);
    await assert.rejects(apiFetch("/games", { errorMessage: "Failed to load games" }),
      (e: unknown) => e instanceof ApiError && e.status === 504 && e.message === expected);
  });
}
```

- [ ] **Step 2: Run.** `npm test` → FAIL, cannot find `@/lib/api/client`.
- [ ] **Step 3: Implement `client.ts`** on `getApiUrl()` from `@/lib/utils`, then `query-keys.ts`.
- [ ] **Step 4: Port the wrappers.** Every function in `lib/api/{games,picks,standings,teams,users}.ts` keeps its name, parameters, return type and current error text as `errorMessage`; bodies become one `apiFetch` call. `getEliminatedCFPTeams` becomes `getEliminatedTeamIds(await getGames(year))`; Task 8 migrates its one caller and deletes it.
- [ ] **Step 5: Port the hooks** to `queryKeys`, and add `useEliminatedTeams`: same key and `queryFn` as `useGames`, with `select: getEliminatedTeamIds`, so it shares the cached request.
- [ ] **Step 6: Verify.** `npm test && npm run typecheck` → pass. `git grep -nE "\bfetch\(" lib/api` → only `client.ts`.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "refactor: share apiFetch and query keys across hooks"`

---

### Task 8: Queries and mutations instead of effects (0.1)

**Files:**
- Create: `lib/api/hooks/use-admin.ts`
- Modify: `lib/api/hooks/use-standings.ts`, `lib/api/teams.ts`, `app/(dashboard)/leaderboard/[userId]/page.tsx`, `app/(dashboard)/admin/page.tsx`, `app/(dashboard)/predictions/page.tsx`, `app/(dashboard)/page.tsx`, `app/(dashboard)/trends/page.tsx`, `components/points-trend.tsx`

**Interfaces:**
- Consumes: `queryKeys`, `invalidateSeason`, `useEliminatedTeams` (Task 7).
- Produces:

```ts
useAdminMutation(season: number, mutationFn: () => Promise<string>) // UseMutationResult<string, Error, void>
useHypotheticalStandings(args: { season: number; winners: Record<string, string>; totalScore?: number })
// UseQueryResult<Standing[]>; replaces the mutation version
```

- [ ] **Step 1: Player page.** Use `useEliminatedTeams(year)` (default `[]`); remove the effect, both `useState`s and the dead `error` branch. Show the existing red error card when the picks or standings query has `isError`, with that error's message. Delete `getEliminatedCFPTeams`.
- [ ] **Step 2: Admin.** `useAdminMutation` → `useMutation` whose `onSuccess` shows the "Success" toast and calls `invalidateSeason`, and whose `onError` shows the "Error" toast (texts and variants unchanged). `LoadingButton` takes `season` and `action`, and uses `isPending` instead of local state. Inline the five one-line handlers.
- [ ] **Step 3: Predictions.** `useHypotheticalStandings` is a `useQuery` with `enabled: Object.keys(winners).length > 0` and `placeholderData: keepPreviousData`. The page shows `Object.keys(predictions).length ? hypothetical.data ?? standings : standings`, with no effects and no `hypotheticalStandings` state. `totalScore` is computed inline by the existing rule (exactly one scored game; a missing or NaN side counts as 0). `loading` = games or standings loading only. On `isError`, render `<p role="alert">` above the leaderboard with the error message. Replace the try/catch in `handlePredictionSelect` (nothing in it can throw) with one functional toggle. Split the page into a wrapper and `<PredictionsContent key={year} />` so a year change resets all selections.
- [ ] **Step 4: Points trend.** `chartConfig` via `useMemo` from `[allUsers, selectedPlayers]` (`undefined` while there are no users); the redraw key is `Object.keys(chartConfig).join()`. Remove the effect and both states.
- [ ] **Step 5: Default selections without effects.** Home: the effective user is the selected one or, if none, what the effect at `page.tsx:35` picks today. Trends: effective players = `selectedPlayers.length ? selectedPlayers : all user ids` (same snap-back to "all" as today). Both derived inline; remove the effects.
- [ ] **Step 6: Verify in the browser** with the playwright-cli skill, dev server running:
  - `/leaderboard/<id>` in a season with finished CFP games: eliminated picks show a red X; exactly one `/api/games` request.
  - `/admin`: "Update Games" → one success toast, and going back to `/games` refetches. Stop Postgres and click again → one error toast.
  - `/predictions` with an incomplete game (if none, set one local game's `is_complete` to false, then restore it): one click → exactly one `POST /api/standings`, and the list does not flash. Deselect → base standings.
  - `/predictions`: select a game, switch year and back → nothing selected.
  - `/trends`: adding and removing players redraws the chart with the right colors.
- [ ] **Step 7: Verify.** `git grep -n useEffect -- 'app/(dashboard)/*page.tsx' components/points-trend.tsx` → no output. `npm test && npm run typecheck && npm run build` → pass.
- [ ] **Step 8: Commit** — `git add -A && git commit -m "refactor: replace fetch effects with TanStack queries"`

---

### Task 9: Split game-card and stop mutating cached games (0.4)

**Files:**
- Create: `components/game-card/{index.ts,base-game-card.tsx,player-game-card.tsx,pickable-game-card.tsx,info-game-card.tsx,game-card-skeleton.tsx,display-game.ts}`
- Delete: `components/game-card.tsx`
- Test: `tests/display-game.test.ts`

**Interfaces:**
- Produces: `index.ts` re-exports everything `components/game-card.tsx` exports today (`BaseGameCard`, `PlayerGameCard`, `PickableGameCard`, `InfoGameCard`, `GameCardSkeleton`, `genericTeam`, `GameStatus`), so no importer changes. `getDisplayGame(game: GameWithTeams, winner: Team, loser: Team): GameWithTeams` in `display-game.ts`.

- [ ] **Step 1: Write the failing test** in `tests/display-game.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { getDisplayGame } from "@/components/game-card/display-game";

const [A, B, C] = ["A", "B", "C"].map((id) => ({ id })) as any[];
const game = (o: object) => Object.freeze({ id: "g", isComplete: false, homeTeam: A, awayTeam: B, ...o }) as any;
const teams = (g: any) => [g.homeTeam.id, g.awayTeam.id];

test("same matchup: the game itself comes back", () => {
  const g = game({});
  assert.equal(getDisplayGame(g, B, A), g);
});
test("TBD slot: picked matchup, winner at home, frozen input untouched", () => {
  const g = game({ homeTeam: null });
  assert.deepEqual(teams(getDisplayGame(g, C, B)), ["C", "B"]);
  assert.equal(g.homeTeam, null);
});
test("pending game with a different real matchup shows the picked one", () => {
  assert.deepEqual(teams(getDisplayGame(game({}), C, A)), ["C", "A"]);
});
test("completed game keeps the real matchup", () => {
  assert.deepEqual(teams(getDisplayGame(game({ isComplete: true }), C, A)), ["A", "B"]);
});
```

- [ ] **Step 2: Run.** `npm test` → FAIL, cannot find `display-game`.
- [ ] **Step 3: Implement `getDisplayGame`** with the condition from `game-card.tsx:305-308`, returning `{ ...game, homeTeam: winner, awayTeam: loser }` in place of the two assignments. Type-only imports.
- [ ] **Step 4: Split the file.** Move each component to its own file with no visual change; `PickIndicator`, `SelectionCircle`, `genericTeam` and `GameStatus` go in `base-game-card.tsx`. `PlayerGameCard` passes `getDisplayGame(...)` to `BaseGameCard`. `"use client"` on every `.tsx` file. Change `GameStatus` to a type-only re-export (`isolatedModules`).
- [ ] **Step 5: Verify.** `npm test && npm run typecheck && npm run build` → pass. Browser: `/leaderboard/<id>`, then click a card to `/games/<id>` → the game page shows the real teams (or TBD), not the player's picked matchup. `/games` and `/predictions` match `.baseline/shots-after/`.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "refactor: split game-card and stop mutating query cache"`

---

### Task 10: README (0.5)

**Files:**
- Modify: `README.md` (full rewrite)

- [ ] **Step 1: Write it** with these sections and facts:
  - **What it is:** a college bowl and 12-team CFP pick'em pool; stack line from this plan's Tech Stack.
  - **Scoring:** table of 1 / 2 / 3 / 4 (bowl and first round / quarterfinal / semifinal / championship); championship total-score tiebreaker 4 closest (shared on ties), 3 within 5, 2 within 10, else 0; equal points break by smaller difference. Rules live in `lib/scoring.ts`.
  - **Local setup:** Node 26 (`nvm use`), `npm install`, copy `.env.example` to `.env.local`, `npm run db:run` (Docker Postgres on port 5433), `npm run db:migrate`, `npm run dev`. Table of every variable in `.env.example` with one line each. State that `NEXT_PUBLIC_VERCEL_ENV=development` allows localhost origins in `proxy.ts`, and that `lib/auth.ts` reads `GITHUB_ID`/`GITHUB_SECRET` until Phase 1 replaces it.
  - **Commands:** `dev`, `build`, `test`, `typecheck`, `db:generate`, `db:migrate`. Vercel runs build then `db:migrate` on deploy (`vercel.json`).
  - **New season (until 2.1):** add the year to `teamsByYear`, `firstRoundByeTeamsByYear` and `cfpStructureByYear` in `db/consts.ts`, deploy, then Ingest Teams → Ingest Games.
  - **Admin workflow:** Ingest Teams → Ingest Games → upload the picks CSV → Update Games after results. Two warnings: CSV upload **replaces** that season's picks, and `/admin` and the write routes are **unprotected** until Phase 1.
- [ ] **Step 2: Verify.** Every command and path named exists: `git grep -niE "template|pnpm|products" README.md` → no output; check each script against `package.json`.
- [ ] **Step 3: Commit** — `git add README.md && git commit -m "docs: rewrite README for the football pool"`

---

## Found while planning, left for later phases

- `@clerk/nextjs` 7 requires Next ≥ 15.2.8, so Task 3 unblocks Phase 1
- Chart rows split when two games share a kickoff time, because rows sort by date then user (`standings/all/route.ts`) → 7.4
- Standings are empty until the first game completes → 2.4
- Historical standings (`numGames`) include final tiebreak points and eliminations → 7.2
- `.env.example` names `AUTH_GITHUB_*` but `lib/auth.ts` reads `GITHUB_*` → Phase 1
