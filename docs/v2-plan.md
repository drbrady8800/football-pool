# Football Pool v2.0 — Work Plan

**Status (2026-12-03):** all phases except 8 are live (PRs #2–#17), plus a UI/UX polish pass. In progress: all-or-nothing picks (below, Phase 6) and a Compare page redesign. Next: Phase 8. Execution history: `docs/superpowers/plans/2026-12-02-v2-execution-schedule.md`.

Handoff doc for a planning/implementation session. Each item has: **where** (file:line, as of 2026-11-29), **today**, **gap**, **effort** (S ≤ 1h · M ≈ half-day · L ≈ 1–2 days), and **strategy**. Line numbers are from read-only Explore passes — re-verify before editing.

## Ground rules (from the owner)
- Treat this as a **v2.0**: clean up freely, don't preserve template cruft. Light testing only — verify in the browser (playwright-cli skill), no big test suite.
- UI must feel **seamless, easy to understand, and exciting**, mobile-first. Use the installed skills: `shadcn`, `web-design-guidelines`, `vercel-react-best-practices`, `tanstack-query`, `frontend-design`.
- ~~Everyone signs in~~ → **Results are public; signing in is only for taking part** (owner, 2026-12-02): anyone can view, players sign in to claim their player and make picks, admin page needs an admin.
- **Picks entered on the site**, CSV upload **kept** as admin backup/bulk path.
- Vegas-odds comparison is explicitly **out of scope** for now.

## Stack snapshot
Next.js 14 App Router (all pages client components under `app/(dashboard)/`), TypeScript, Tailwind + shadcn/Radix, Recharts, TanStack Query, Drizzle + Neon Postgres (`db/schema`, `db/migrations` 0000–0007), NextAuth (GitHub), Vercel (`vercel.json` runs `db:migrate`). External data: CollegeFootballData (`lib/api/external.ts`). Bracket structure hardcoded per year in `db/consts.ts` (`teamsByYear`, `firstRoundByeTeamsByYear` :126, `cfpStructureByYear` :141 — 11 games w/ `dependsOn`).

## Suggested order (dependencies)
1. Phase 0 Foundations → 2. Phase 1 Auth → 3. Phase 2 Data model → 4. Phase 3 Season & live data → 5. Phase 4 Picks UX/mobile → 6. Phase 5 Bracket → 7. Phase 6 Pick on site → 8. Phase 7 Analytics.
Phases 4 and 7 items are mostly independent of each other and can be parallelized once Phase 2 lands.
Phase 9 (owner, 2026-12-02): 9.5 (mock season) right after Phase 2, before Phases 5 and 6; 9.1 tokens before or with the UI plan so later phases build on them; 9.3 and 9.4 land with Phases 5.3 and 6; 9.2's always-on rules apply to every phase from now on; the setting itself comes after 9.1.

---

## Phase 0 — Foundations & cleanup

### 0.1 Use TanStack everywhere / shared fetch — *list: "Use tanstack instead of fetch"* — **M**
- **Today:** TanStack is installed (`lib/api/hooks/*`) but raw fetch/useEffect remains: `leaderboard/[userId]/page.tsx:47,59-70` (eliminated teams; dead `error` state), `admin/page.tsx:27-48` (manual LoadingButton, no invalidation), `predictions/page.tsx:27-60` (useEffect calling `mutateAsync`), `points-trend.tsx:102` (derived state in effect). Every `lib/api/*.ts` repeats fetch+`!ok`+json.
- **Strategy:** one `apiFetch<T>()` helper; query-key factory per resource keyed by `season`; `useMutation` + `invalidateQueries` for admin actions; derive state with `useMemo` not effects. Revisit `query-provider.tsx` defaults (5-min staleTime, no refetchOnWindowFocus) once live scores exist.

### 0.2 Security quick wins — **S**
- CFBD key is `NEXT_PUBLIC_` and called from browser via `lib/api/hooks/use-external.ts` (unused) → delete hook, rename env var to server-only, call CFBD only from server.
- Remove Duke `console.log`s `db/utils/ingest-games.ts:182-185` (also the one uncommitted change).

### 0.3 Dead code & typos — **S**
- Unreachable code after early return in `middleware.ts:59-60` (handled in 1.1), `app/(dashboard)/actions.ts`, `search.tsx`, `user.tsx` (never rendered — may reuse for 1.1), `VercelLogo`, `deploy` script → missing `migrations.ts`. Typos: `CarderHeaderWithLink`, `miniture` prop. Login copy "This demo uses GitHub".

### 0.4 Consolidate scoring into one module — **M** (prereq for 2.2, 7.x)
- Duplicates: tiebreak scoring `app/api/standings/route.ts:20-53` ≡ `db/utils/get-prediction-points.ts:8-32`; championship lookup `route.ts:84-98` ≡ `get-prediction-points.ts:37-51`; eliminated teams server `route.ts:129-152` ≡ client `lib/api/teams.ts:64-76`; points-sum query GET `:155-173` ≡ POST `:246-262`. Standings route is 341 LOC.
- **Strategy:** `lib/scoring.ts` of **pure** functions (point value, eliminated teams, max points, tiebreak, standings from picks+games) usable both server and client — this unlocks client-side projection (7.5) and comparison (7.6). Route handlers become thin.
- Also split `components/game-card.tsx` (400 LOC) into Base/Player/Pickable files; fix `PlayerGameCard` mutating the `game` prop (:305-311) — shared query-cache object.

### 0.5 README — *list: "README"* — **S**
- `README.md` is the Next.js admin template. Write: what the pool is, scoring rules, local setup (env vars, Neon, `db:migrate`), season rollover steps (until 2.1 removes them), admin workflow.

---

## Phase 1 — Auth (sign in to take part; results public) — *list: "Auth"* — **L**
- **Today:** `middleware.ts:59-60` returns `NextResponse.next()` first → nothing protected; `/api/*` bypasses auth (:95-97); `isPublicPath` bug makes `/` public via `pathname === '/'` inside `.some` (:78-79). `lib/auth.ts:4-11` GitHub-only, no callbacks, no `isAdmin` on session. `users` table (`id,name,email unique,isAdmin`) has no link to an auth identity; users are only created by CSV ingest.
- **Unprotected writes:** POST/PUT `/api/games`, POST/PUT `/api/teams`, POST `/api/picks` (**wipes the season's picks**, `ingest-picks.ts:247-250`), `/admin` page.
- **Linking (owner, 2026-11-29, replaces email matching below):** players sign up with any email; on first sign-in they choose their player from the unclaimed list or enter a new name (one atomic claim per player). Google sign-in yes, Apple no, no magic links. No separate "not in the pool" screen. Admins come from `ADMIN_EMAILS` (verified emails only).
- **Strategy (decided: Clerk, free tier):** replace NextAuth with `@clerk/nextjs` (remove `lib/auth.ts`, `app/api/auth/[...nextauth]`, GitHub env vars). Use `clerkMiddleware` in `middleware.ts` (fixes the early return and the `isPublicPath` bug); `<SignIn/>`/`<UserButton/>` replace `/login` and the unused `user.tsx`. Enable Clerk email+password plus optional Google/Apple; **no magic links** (owner preference). Link Clerk user → pool user by email: on first sign-in (Clerk webhook or lazy lookup in `requireUser()`), match `users.email` (CSV-created) and store `clerkUserId` on `users` (new column). Admin = `users.isAdmin` (or Clerk `publicMetadata.role`). `requireUser()` / `requireAdmin()` helpers in every write route; guard `/admin`. Can install via the Vercel Marketplace Clerk integration to auto-provision env vars.

---

## Phase 2 — Data model

### 2.1 CFP bracket as data, placeholder games — *enables 5.x, 7.1, 7.2* — **L**
- **Today:** `ingestGames` skips games whose teams aren't in `teamsByYear` (`ingest-games.ts:106-109`), `getTeamId` throws on unknown (:29-40), `updateGames` same (:164) → TBD CFP games never auto-created. Yet `games.homeTeamId/awayTeamId` are nullable (migration 0004) and `ingest-picks.ts:147` requires exactly 11 CFP games — placeholders were probably inserted by hand. CFP game number = index after sorting by `gameDate` (`ingest-picks.ts:138-145`) — fragile. Championship found by name `%National Championship%` (`standings/route.ts:95`) vs CFP filter `%College Football Playoff%` — verify both match the final.
- **Strategy:** add `cfpSlot` (1–11) and/or `round` column on `games`; create placeholder rows for every bracket slot with null teams; fill teams as earlier rounds complete (winner of `dependsOn` games). Long-term: move `cfpStructureByYear`/`firstRoundByeTeamsByYear` into DB or a typed per-season config so a new season needs no code edits (**effort L, could defer**).

### 2.2 Point value on games — *list: "Add point value to games"* — **M**
- **Today:** no column; `getGamePointValue` (`lib/utils.ts:51-62`) derives from game **name** (Champ 4, Semi 3, QF 2, else 1). Used in `updatePicksPoints` (`ingest-games.ts:141-152`), hypothetical POST (`standings/route.ts:305`), `getMaxPoints` (`lib/utils.ts:64-82`).
- **Strategy:** `games.pointValue int not null default 1`, backfill from current rule (or from `round` in 2.1), replace all three call sites; show the value as a badge on game cards (makes stakes visible — part of "exciting").

### 2.3 No duplicate picks — *list: "Don't duplicate picks in ingestion"* — **M**
- **Today:** no unique constraint on (user_id, game_id). Ingest deletes the whole season then bulk inserts **without a transaction** (`ingest-picks.ts:247-266`). Dupes can come from: same Name twice in CSV; regular-game lookup (:189-194) **not filtered by season** (can match last year's game); two "X vs Y" columns resolving to the same game.
- **Strategy:** migration adding unique index `(user_id, game_id)` (dedupe existing rows first); season filter in lookup; dedupe by name with a warning; wrap in a transaction; switch to `onConflictDoUpdate` per user so CSV and site picks (Phase 6) coexist instead of wipe-and-replace. Return an ingest report (rows, skipped, warnings) to the admin UI.

### 2.5 Merge players (admin) — *owner request 2026-11-29* — **M**
- Admin maps a sign-in or new player to an existing player; one merge function also cleans up duplicate names (trim, case). See Phase 1 for linking.

### 2.6 Season history — *owner request 2026-11-29* — **M**
- Per-season points and rank for each player, on their page, plus a My history link.

### 2.4 Users per season — **S/M** (*my addition*)
- `api/users` doesn't filter by season and `users` has no season → every user appears in every year. Derive "participants in season X" from picks, or add a `season_participants` table.

---

## Phase 3 — Seasons & live data

### 3.1 Select year — *list: "Select year - games only shown per year"* — **S/M**
- **Today:** mostly works: `?year=` via `lib/contexts/year-context.tsx:21-31`, default `getBowlYear()` (`lib/utils.ts:12-19`), selector `components/year-selector.tsx` in `layout.tsx:26`. Gaps: users not per-season (2.4); `standings` POST uses body `yearParam` without `parseInt` (:217); seasons need `teamsByYear` code edits; regular-game pick lookup ignores season (2.3).
- **Strategy:** fix those gaps; make year a prominent, persistent control (keep in URL; consider remembering last choice); all query keys include season.
- **Owner, 2026-12-02: the selected year sticks.** A year picked in the top bar stays selected on every page the person reaches next: nav and in-page links, breadcrumbs, sign-in/sign-up and their return, Google sign-in, sign-out, `/welcome`, the admin gate and any other redirect. The URL's `?year=` stays the source of truth (shareable), and the last choice is remembered for the tab so a redirect that drops the query cannot reset it. Done in the Phase 2 plan, Task 11.

### 3.2 Auto-update scores on visit — *list: "Auto game update when someone logs on" + "Auto update on visit" (duplicates)* — **M**
- **Today:** `updateGames` (`ingest-games.ts:154-216`) via `PUT /api/games` (`app/api/games/route.ts:80-110`), only from admin button. Unauthenticated. N+1 queries per game.
- **Strategy:** server-side `syncIfStale(season)` with a `sync_state(last_synced_at)` row; any page load (or a lightweight `/api/sync` call from the layout) triggers it if > N minutes old (N≈2 during live windows, longer otherwise); single-flight lock so concurrent visitors don't stampede. Optionally add a Vercel cron during bowl season. Batch the DB writes.
- ⚠️ **Bug to fix first:** `transformGameData` sets `winningTeamId` from points even when game is not complete (`ingest-games.ts:52-57`) → auto-sync mid-game would award points early. Only set winner when `completed`.

### 3.3 Live scoreboard — *list: "Add live scoreboard"* — **M/L**
- **Today:** only `games.isComplete`; home shows today's games only (`page.tsx:41-42,81`). CFBD `/games` has no clock/period; live needs CFBD `/scoreboard` (not wrapped).
- **Strategy:** wrap `/scoreboard` server-side; add `status` (scheduled/in_progress/final), `period`, `clock` to games (or a transient cache); `refetchInterval` (~30–60s) only while any game is in progress. UI: sticky scoreboard strip at top showing live games, score changes animate, each game shows "N of M players picked X" and how the live result would move the leaderboard — this is the "exciting" centerpiece. Pairs with 4.6.

---

## Phase 4 — Picks UX & mobile

### 4.1 Mobile menu closes on selection — *list: appears twice* — **S**
- `components/navigation.tsx:105-129`: uncontrolled `<Sheet>`, links (:117-124) not wrapped in `SheetClose`. Fix: wrap links in `SheetClose asChild` (or control `open` and close on `usePathname` change). Add active-route styling (desktop has it at :77-79).

### 4.2 Mobile view — *list: "Add bracket view / Mobile view"* — **M**
- Known issues: game card cramped at 360px (`game-card.tsx:192-243`, `p-6`, `w-16` logos), skeleton `w-96` (:382) wider than phones; `trends/page.tsx:39` `gap-24` in flex-row; `points-trend.tsx` no mobile height (~:150), -45° labels clipped; double padding `games/page.tsx:20`, `leaderboard/[userId]/page.tsx:92,99`; header in `layout.tsx:20-27` not flex (MobileNav + Breadcrumbs stack); fixed `w-[180px]` selects (`page.tsx:62`, `leaderboard/page.tsx:40,58`).
- **Strategy:** mobile-first audit with playwright-cli at 375px on every route; consider bottom tab bar for primary nav on mobile. Run `web-design-guidelines` review.

### 4.3 Picks always two columns — **S/M**
- `leaderboard/[userId]/page.tsx:144` (skeleton :28) and `components/games-list.tsx:24,71` use `grid-cols-1 xl:grid-cols-2`; `games-list` drops to 1 col in `predictionMode`; cards `max-w-2xl` (`game-card.tsx:319`), inner layout flex-col→12-col grid at md (:192-193).
- **Strategy:** `grid-cols-2` at all widths requires a **compact card variant** (logo + abbr + score, stacked) for small screens. **Open question:** literally 2 columns on a phone, or 2 columns from tablet up? (My guess: compact 2-col on phone is what's wanted.)

### 4.4 Alive teams on top — **S**
- Sort is by `gameDate` only (`leaderboard/[userId]/page.tsx:51-55`). Eliminated teams already fetched (:59-70 via `lib/api/teams.ts:45`).
- **Strategy:** sort key: [pending & alive] → [pending, dead] → [complete], then date. Use shared `eliminatedTeams` from 0.4. Non-CFP bowls are single games, so "alive" only meaningfully applies to CFP picks — confirm desired order for bowls.

### 4.5 X out impossible picks — **S**
- Partly exists: `PlayerGameCard` (`game-card.tsx:300-303`) flags when picked **winner** is eliminated. Gaps: doesn't flag when the picked **loser/opponent** is gone (matchup impossible), CFP-only, depends on separate client fetch.
- **Strategy:** compute "possible" from the bracket (2.1) — a pick is dead if either team in the user's predicted matchup can no longer reach that slot. Show strikethrough + muted card + lost-points note.

### 4.6 Page through games at top — **M**
- Nothing paginates; home shows only today's games at the bottom; `/games` is two long vertical lists; no carousel in `components/ui`.
- **Strategy:** horizontal, swipeable games strip at the top of the dashboard (shadcn `carousel`), grouped by day, auto-scrolled to "now"/live games. Merge with 3.3 so live scores live in this strip.

---

## Phase 5 — Bracket

### 5.1 Losing team on pick — *list: "Add losing team id to the pick"* — **done (verify)**
- `db/schema/picks.ts:16` `losingTeamId` NOT NULL (migrations 0006/0007), populated for regular games (`ingest-picks.ts:202`) and CFP (`processCFPPicks` :33-102 using `dependsOn` + bye opponents). Remaining work is consuming it in 5.2.

### 5.2 Bracket view — *list: "Add bracket view"* — **L**
- No bracket UI exists (only a comment at `games/[gameId]/page.tsx:179`).
- **Strategy:** `/bracket` page rendering the 12-team CFP from `cfpSlot`/`dependsOn` (2.1): actual results, plus a per-user overlay ("my bracket" vs reality: correct/incorrect/dead). Mobile: round-by-round swipe instead of a full tree. Reuse player selector for viewing others' brackets.

### 5.3 Fill bracket from previous picks — *list: "Fill in picks for all teams in championship", "Add championship based on previous picks", "Fill out bracket based on previous picks" (one feature)* — **M**
- A user's championship pick = game-11 pick row; winner/loser derived from their 9/10 picks. `PlayerGameCard` (:305-311) shows picked matchup for TBD games by **mutating props** (fix in 0.4).
- **Owner, 2026-12-02:** picking must be one tap per game; the picked team moves straight into the next round (see 9.4).
- **Strategy:** a pure `resolveUserBracket(picks, structure)` that returns each slot's predicted matchup from the user's earlier picks; use it in the bracket view, game cards for TBD games, and the pick form (Phase 6). Placeholder games (2.1) required.

---

## Phase 6 — Pick on the website — *list: "Pick in the website"* — **L**
- **Today:** `POST /api/picks` (`app/api/picks/route.ts:67-111`) is CSV-only. Reusable: `PickableGameCard` (`game-card.tsx:257`), used in `games-list.tsx:75-85` and `score-prediction-form.tsx`.
- **Strategy:** authenticated JSON `PUT /api/picks/me` upserting one user's picks (relies on 2.3 unique index); lock each game at kickoff (server-enforced); bracket validation reusing `processCFPPicks` logic; client auto-fills later CFP rounds from earlier picks (5.3); championship score (tiebreaker) input; autosave with clear "saved/locked" state, progress ("27/41 picked"), deadline countdown. CSV upload stays on `/admin` but switches to upsert.
- **Owner, 2026-12-02:** after sign-in, a player with no picks for an open season goes straight to the picks page (9.3); the form follows 9.2 and 9.4.
- **Answered:** all picks lock before the first bowl; others' picks stay hidden until lock (see Owner decisions).
- **Owner, 2026-12-03 — all or nothing:** it must not be possible to make only some picks. Taps (and the tiebreaker) autosave a private **draft**. "Submit my picks" sits at the top and the bottom of the page and is enabled only when every bowl, the whole bracket and the tiebreaker are filled; a confirm dialog warns it is final. A submitted sheet is **final** (no edits, even before lock). A sheet not submitted by lock is **not entered** (no picks, no points, absent from standings and every other view). CSV upload rejects incomplete players. Stored as a `pick_submissions` row per player and season; existing 2024/2025 sheets are backfilled as submitted.

---

## Phase 7 — Predictions & analytics

### 7.1 Predictions with future CFP games (keep page hidden) — **M**
- Page shows all `!isComplete` games (`predictions/page.tsx:118`), but TBD CFP games aren't in DB (see 2.1). If present, `BaseGameCard` substitutes `genericTeam` id `'N/A'` (`game-card.tsx:14-21,71,197,216`) → picking it predicts `'N/A'`. No propagation of predicted winners into later rounds.
- Nav link already commented out (`navigation.tsx:50-54`); route still reachable by URL — leave or gate behind admin until 7.5 ships.
- **Strategy:** after 2.1, populate TBD slots from the scenario's earlier predicted winners (same `resolveBracket` as 5.3).

### 7.2 Total possible points incl. future CFP games — **S/M**
- `getMaxPoints` (`lib/utils.ts:64-82`, called `standings/route.ts:179`): current + 4 tiebreak if `eliminatedTeamIds.length < 11`, + value of pending picks whose winner isn't eliminated. Gaps: missing future CFP games add 0; no check that the picked team can still *reach* that slot; +4 tiebreak given to everyone; hardcoded 11. Also verify drizzle 0.31 null-relation behavior used at `route.ts:110-126` / `utils.ts:72`.
- **Strategy:** after 2.1 + 5.3, max = current + Σ pointValue of pending picks still reachable (+ tiebreak max). Lives in `lib/scoring.ts`.

### 7.3 Score on prediction — *list: "Add Score to prediction"* — **S/M**
- `scorePredictions` (`db/schema/scorePredictions.ts:9-14`: userId, season, score = predicted championship total) is filled from CSV and only used server-side for tiebreaks. No API exposes it; the predictions page only collects a hypothetical final score.
- **Strategy:** expose via standings/user endpoint; show each player's tiebreaker on leaderboard/player pages and in comparison (7.6); collect it in Phase 6 form. **Interpretation (my guess):** "add score to prediction" = show/enter the championship total score; confirm.

### 7.4 Points trend start/end — **S**
- `components/points-trend.tsx:131-166`: x-axis `dataKey="game"`, no domain/Brush; data from `/api/standings/all` (`all/route.ts:43-71`) — rows lack `gameDate`/`gameId`; labels "ABBR vs ABBR".
- **Strategy:** add `gameId`/`gameDate` to rows; range selector (two selects or a Recharts `Brush`, plus presets "All / CFP only / Last 7 days"); slice client-side. Use the `dataviz` skill for chart polish.

### 7.5 Point projection (what-if) — **M**
- *Owner's definition:* select outcomes for hypothetical games and see where everyone's points land.
- **Today:** `/predictions` already does this via `POST /api/standings` (`route.ts:213-341`, `useHypotheticalStandings`), shows projected `Leaderboard` (`page.tsx:141`). Limits: server round-trip per click, effect depends on mutation object (`page.tsx:68`, can re-fire), no maxPoints, blocked by TBD games (7.1).
- **Strategy:** fetch all season picks + games + score predictions once; compute projection **client-side** with `lib/scoring.ts` (instant feedback); show rank movement arrows (↑2), "clinch/eliminated" badges. Then un-hide the page. Consider merging with 7.6 into one "Scenarios" area.

### 7.6 Comparison — **L**
- *Owner's definition:* pick myself + one or more players; see our picks lined up in a table; which games I need to pass them; whether passing is still possible.
- **Today:** none. Building blocks: `/leaderboard/[userId]`, `/games/[gameId]` (picks grouped by team), `components/multi-select.tsx`, `GET /api/picks` (single `userId` only — fetch season once and filter), points + maxPoints per user.
- **Strategy:** `/compare?me=…&vs=…,…`: table rows = games (pending first), columns = players, cells = pick (logo), highlight **differing** picks; summary per opponent: current gap, max swing remaining, "can still pass: yes/no", and the minimal set of outcomes needed (pending games where picks differ, sorted by point value — that's the "what I need" list). One-click "send to projection" (7.5) with those outcomes pre-filled.

### 7.7 Picks analysis — **M**
- *Owner's definition:* how many people picked each team per game (Vegas odds later, out of scope).
- **Today:** only per-game client grouping in `games/[gameId]/page.tsx` (~:60-75).
- **Strategy:** new `GET /api/picks/summary?year=` with SQL `GROUP BY game_id, winning_team_id`; UI: split bar per game (% picked each side) on game cards and an analysis page highlighting most-contrarian picks, consensus locks, and biggest upsets (low pick% that won). Leave a seam for odds later.

---

## Phase 8 — Email receipts — *owner request 2026-11-29; only with a free service* — **M**
- Send each player a receipt of their picks (and tiebreaker) once picks lock, and when they save changes before lock. Depends on Phase 6 (picks on the site) and Phase 1 (verified email).
- **Free options checked 2026-11-29:** Resend free tier (3,000/month, 100/day, 3 domains) but it only sends to others from a domain the owner verifies; `resend.dev` sends only to the account owner. Brevo free ~300/day (confirm on its pricing page; sender rules for addresses without an owned domain unverified). Gmail SMTP with an app password on an account with 2-Step Verification (~500/day, unverified) works without a domain, from that Gmail address. A domain is the same one Clerk production needs, so buying it settles both; until then pick Gmail SMTP or leave receipts off.
- Send from one server module behind an `EMAIL_PROVIDER` env var so the choice can change; a failed send never blocks saving a pick; no secret reaches the client. Plan after Phase 6 lands.

---

## Phase 9 — UX consistency and easy for everyone — *owner request 2026-12-02* — **L**
Much of the pool is the owner's family, many of them older. The site should look like one thing everywhere and be obvious to use the first time, on a phone, without help.

### 9.1 One look everywhere — **M**
- **Owner:** "use the same colors and styles throughout the app."
- **Strategy:** one set of design tokens in `app/globals.css` (colors, type scale, spacing, radius, shadows) and shared shadcn components; every page and state (loading, empty, error, locked, signed-out) uses them; remove one-off hex values, ad-hoc font sizes and duplicate card/button variants (builds on the UI plan's "one card everywhere"). Clerk's `lib/clerk-appearance.ts` reads the same tokens. A short `docs/design.md` lists the tokens and when to use each.
- **Check:** a grep finds no colors or font sizes outside the tokens; every page screenshotted at 375 and 1280px side by side looks like one app.

### 9.2 "Bigger text and buttons" setting — **M**
- **Owner, 2026-12-02:** an easy-to-use mode as a toggle, saved in the user's settings in the database, **off by default**.
- **Always on, for everyone (no toggle):** WCAG AA contrast; plain words on every button and label ("Save my picks", not an icon alone); no hover-only or gesture-only actions; "Saved" after every change; plain-language errors that say what to do next; the pick deadline as a countdown (owner, 2026-12-02: no date and time needed); works at 200% browser zoom.
- **The setting adds:** body text 20px (never below 18px), tap targets at least 56px with more space between them, AAA contrast for text, one column on every screen, and secondary detail (charts, extra stats) folded behind a "More" button. Built on the 9.1 tokens (a `data-easy` attribute on `<html>` scales them), so no page needs its own version.
- **Stored:** a `users.easy_mode boolean NOT NULL DEFAULT false` column on the player's row, read by the dashboard layout so the first paint is already right (no flash). Switched in one place: a "Bigger text and buttons" item in the account menu, plus a one-time offer on `/welcome` after choosing a player. Signed-out visitors (results are public) can switch it too; theirs lives in a cookie and is copied to the account on first sign-in.
- The name shown is "Bigger text and buttons"; nothing in the UI calls it an age setting.
- **Check:** with the setting on, sign-up → choose player → make picks → see standings on a phone needs no explanation for someone new to the site; `web-design-guidelines` audit passes in both modes.

### 9.3 Straight to your picks after sign-in — **S** (*needs Phase 6*)
- **Owner:** "on sign in if you pick your person and have not picked picks for the year you should be taken straight to the picks."
- After sign-in or after choosing a player, if picks for the current season are open and the player has made none, go to the picks page for that season (with the year kept, 3.1). This wins over the usual return-to-where-you-were; once they have any pick, or picks are locked, sign-in returns them where they were. Once per sign-in, never a loop.

### 9.4 One-tap bracket picking — **M** (*with 5.3 and Phase 6*)
- **Owner:** "When picking it should be very simple to pick the bracket, your selected team should go onto the next round."
- Tapping a team picks it and immediately places it in the next round's game; the championship fills from the semifinal picks. Changing an earlier pick updates the later games it fed; any later pick that no longer fits is cleared with a plain message ("Your Quarterfinal pick Texas was removed because you changed your First Round pick"), never silently. Uses `resolveMatchups` from Phase 2.
- Bowls and the bracket on one simple, scrollable page on a phone, with progress ("27 of 41 picked") and the tiebreaker score last.

### 9.5 Mock season for local testing — **S** (*do first: before Phases 5 and 6*)
- **Owner:** "for testing on my local we should make some mock games and tournament until we have the real thing."
- `npm run db:seed-mock` fills the **local** database with a made-up season: a bowl list, a full 12-team bracket with placeholder later rounds, games in every state (upcoming, in progress, final), a few test players with no, partial and full picks. `npm run db:reset-mock` removes it. The script refuses to run unless `POSTGRES_URL` points at localhost, and nothing about it ships to production. It uses a mock season config next to the real ones, so the 2026 config can be filled in after Dec 6 without touching it.

---

## Item → section index (owner's original list)
| Original item | Section | Effort |
|---|---|---|
| Mobile menu closes on selection / Auto close mobile menu | 4.1 | S |
| Add losing team id to the pick | 5.1 (done) | – |
| Add bracket view / Mobile view | 5.2 / 4.2 | L / M |
| Page through games on top | 4.6 | M |
| Select year | 3.1 | S/M |
| Prediction page allows future CFP games (hidden) | 7.1 | M |
| Total possible points incl. future CFP | 7.2 | S/M |
| Picks double column always | 4.3 | S/M |
| Alive teams on top | 4.4 | S |
| Fill in picks for all teams in championship / Add championship from previous picks / Fill out bracket from previous picks | 5.3 | M |
| Picks x out if not possible | 4.5 | S |
| Add score to prediction | 7.3 | S/M |
| Picks analysis | 7.7 | M |
| Auto game update on log on / Auto update on visit | 3.2 | M |
| Don't duplicate picks in ingestion | 2.3 | M |
| Points trend start/end | 7.4 | S |
| Point projection | 7.5 | M |
| Comparison | 7.6 | L |
| Live scoreboard | 3.3 | M/L |
| Auth | 1 | L |
| Pick in the website | 6 | L |
| README | 0.5 | S |
| Use tanstack instead of fetch | 0.1 | M |
| Add point value to games | 2.2 | M |

## Owner decisions (2026-11-29)
- **Public results (2026-12-02):** no sign-in needed to view anything; sign-in to take part (claim player, picks, own history); admin page admin-only; others' picks hidden until lock for everyone.
- **Frontend-design skill** is required for all frontend work.
- **Old data:** 2024/2025 scores are not repaired (owner: it is a local DB).
- **Names:** all player names are trimmed; `Curtis` and `Curtis ` are one person and are merged. (2.4)
- **Account mapping:** admins can map a sign-in or new player to an existing player (merge), and each player sees their history across seasons. (1, 2.5, 2.6)
- **Site beats CSV:** picks made on the site are never overwritten by a CSV upload. (2.3, 6)
- **Trend chart:** five highlighted players, "CFP only" shows season totals; no bottom tab bar for now; one game card everywhere (see 2026-12-03 below for which card). (7.4, 4.x)
- **Domain:** owner is buying one (used by Clerk production and email).
- **Email receipts of picks:** a Phase 8, only if a free service works.
- **Sign-in:** Clerk free tier. No magic links; not everyone has Google → email+password, social optional. (Phase 1)
- **Pick lock:** every pick locks before the first bowl kicks off. (Phase 6)
- **Visibility:** others' picks hidden until lock. Enforce server-side in `GET /api/picks` (not just UI). (Phase 6, 7.6, 7.7)
- ~~**Two columns:** two columns on phones too~~ → **One card per row on phones is fine** (owner, 2026-12-03: the two-column request was over-read). (4.3)
- **Alive on top:** upcoming bowls + CFP picks with teams still alive first, finished games last. (4.4)
- **Add score to prediction:** show and enter the championship total-score tiebreaker. (7.3, Phase 6)
- **New season setup:** a typed config file per season (e.g. `config/seasons/2026.ts` with teams, byes, bracket) replacing the year maps in `db/consts.ts`. (2.1, 3.1)

## Owner decisions (2026-12-03)
- **Original game cards:** the pre-v2 cards (`components/game-card/*`: team-color gradients, round white logo badges, green check / red X) are back, literally, not restyled. Their logic was made sound (no-winner finals pending, live scores, swapped matchups, missing logos). Their look is off-limits; only display bugs get fixed. This supersedes the UI plan's team-color card and the PR #10 gradient restyle.
- **Bracket:** `/bracket` uses its own classic matchup cells (two-row boxes joined by connector lines), not the game cards.
- **Design:** direction "Pick sheet and pen" (`docs/design-direction.md`): Instrument Sans everywhere; ink/paper/page greys; ballpoint blue `#1E3FAE`; goldenrod kept; won `#15803D` / lost `#B91C1C`. The only playful layer is die-cut **stickers** (crown, toilet bowl, star, trophy), not handwriting. The active nav item gets a sketched ballpoint underline. See `docs/design.md`.
- **Picks are all or nothing:** draft autosave, submit when complete, submitted is final, unsubmitted at lock is not entered, CSV rejects partial. (Phase 6)
- **Compare page:** must be intuitive: plain-language summary first, differences ordered by what is at stake, every highlight explained in words.
- **Workflow:** Claude merges PRs once Vercel checks pass. Stale Neon `preview/*` branches of merged PRs are deleted (free plan: 10 branches).
