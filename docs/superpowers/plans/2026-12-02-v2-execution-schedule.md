# v2 Execution Schedule (after Phase 2)

How the remaining plans run in parallel once Phase 2 (`2026-11-29-phase-2-data-model.md`) is merged to `main`: which plans run together, what each one needs first, the merge order and why, who fixes which conflicts, the migration rule, the database for each worktree, and the open questions for the owner.

Binding: `docs/v2-plan.md`. Where a plan disagrees with this schedule about order or ownership, this schedule wins; the plans were edited to match it on 2026-12-02.

## Outcome (2026-12-03)

All waves ran and merged: #5 9.1A, #6 4/7A, #7 P3 1–7 + 9.5, #8 UI, #9 P3 8–9, #11 P5, #13 4/7B (+ the original game cards, owner decision), #14 P6, #15 9.2B, then #16/#17 a UI/UX polish pass. Deviations: P5 Tasks 1–3, 9.2B Tasks 4–6 and P6 Tasks 1–2 started before UI merged (owner: parallelize); the UI plan's team-color card was replaced by the original cards; one card per row on phones. Migrations so far: 0010 (P3), 0011 (9.2B); next: `pick-submissions` (all-or-nothing picks).

## Plans

| Short name | Plan | Branch / worktree |
|---|---|---|
| 9.5 | `2026-12-02-phase-9-mock-season.md` | `v2-mock-season` |
| 9.1A | `2026-12-02-phase-9-design-and-easy-mode.md`, Part A (Tasks 1–2) | `v2-design-tokens` |
| 4/7A | `2026-12-02-phase-4-7-picks-ux-analytics.md`, Part A (Tasks 1–6) | `v2-phase-4-7` (Part A PR) |
| P3 | `2026-12-02-phase-3-seasons-live.md` | `v2-phase-3` |
| UI | `2026-11-29-independent-ui.md` | `v2-independent-ui` |
| P5 | `2026-12-02-phase-5-bracket.md` | `v2-phase-5` |
| 4/7B | `2026-12-02-phase-4-7-picks-ux-analytics.md`, Part B (Tasks 7–13) | `v2-phase-4-7` (rebased after Part A merged) |
| 9.2B | `2026-12-02-phase-9-design-and-easy-mode.md`, Part B (Tasks 3–7) | `v2-easy-mode` |
| P6 | `2026-12-02-phase-6-site-picks.md` | `v2-phase-6` |

## Waves

| Wave | Starts when | Runs in parallel | Merge order within the wave |
|---|---|---|---|
| 1 | Phase 2 merged | 9.5, 9.1A, 4/7A, P3 (Tasks 1–7) | 9.5 → 9.1A → 4/7A → (UI, wave 2) → P3 |
| 2 | 9.1A merged | UI (P3 keeps going; its Task 8 waits for UI if it can) | UI → P3 |
| 3 | UI merged (P5 also needs 9.5; 4/7B also needs 4/7A) | P5, 4/7B, 9.2B; P6 may start stacked on `v2-phase-5` | P5 → 4/7B → 9.2B |
| 4 | P5 merged | P6 (rebased onto `main`) | P6 |

Then Phase 8 (email receipts) is planned on top of P6, per the spec.

### Prerequisites and why this order

- **9.5 (mock season)** needs only Phase 2. Merges first: the spec puts it "right after Phase 2, before Phases 5 and 6"; every later plan's browser checks use its Test season (2099); it owns `extraSeasons()` and `currentSeason()` (`lib/server/current-season.ts`), which P3, P6 and the year selector consume.
- **9.1A (tokens, shared primitives, `EmptyState`/`ErrorState`/`SignInPrompt`)** needs only Phase 2. Merges before UI starts (spec: "9.1 tokens before or with the UI plan"); the UI plan is already amended to build on it.
- **4/7A (pure modules, `/api/scoring`, reach-aware max points)** needs only Phase 2. Merges as its own PR in wave 1 so it is the single creator of `lib/reach.ts` (`pruneWinners`, `canWinSlot`, `pickReach`, …) and `lib/pick-lock.ts` (`getLockAt`, `isLocked`, `hideUntilLock`) before P5 extends them.
- **P3 (season parser, auto-sync, live strip)** needs Phase 2; uses 9.5's helpers and mock seed. Executes in wave 1 but merges **after UI** (its own cross-phase note: "merge the UI plan first if possible"), so its strip goes under the UI plan's header and its live status line goes into the UI plan's `GameCard`, not the old `base-game-card.tsx`. If UI is late, P3 may merge first; then UI carries P3's `Live {formatLiveStatus}` status line into the new card.
- **UI** needs Phases 0–2 and 9.1A.
- **P5 (bracket, lock window, picks hidden until lock)** needs Phase 2, UI, 9.5, and (by this order) 4/7A and P3 merged. Merges first in wave 3: it is the server-side enforcement of "others' picks hidden until lock", and 4/7B and P6 consume its `<LockCountdown>`, `<PicksHidden>`, `picksWindow`, `canSeePicks`.
- **4/7B (cross-outs, games strip, tiebreaker display, what-if, compare, analysis)** needs UI, 4/7A, P3 (live data for the home strip) and P5 (`<PicksHidden>`; it also switches P5's `getPickState` callers to `ReachContext`).
- **9.2B (one look everywhere, `users.easy_mode`, the setting)** needs UI. Merges last in wave 3: its sweep turns every page onto the tokens, turns 4/7's `data-secondary` wrappers into `MoreDetails`, and its grid test (`easy:grid-cols-1`) must see the pages of P5 and 4/7B.
- **P6 (picks on the site, 9.3, 9.4)** needs P5 (and everything before it). It may execute stacked on `v2-phase-5` during wave 3; it merges after P5 and preferably after 9.2B (its UI then uses `easy:`, `tap-target`, state components, and `EasyModeOffer` → `/continue`; both plans already handle either order).

## Shared names (one creator each)

| Name | Created by | Consumers |
|---|---|---|
| `lib/reach.ts`: `pruneWinners`, `possibleEntrants`, `canWinSlot`, `pickReach`, `toTeamBracket`, `actualSlotWinners` | 4/7A Task 1 | P5 (`pruneBracket` wraps `pruneWinners`; bracket "dead" overlay), 4/7B, P6 (through P5) |
| `lib/pick-lock.ts`: `getLockAt`, `isLocked`, `hideUntilLock` | 4/7A Task 3 | P5 (adds `PicksWindow`, `picksWindow`, `canSeePicks`, `formatCountdown`), P6 |
| `<LockCountdown>`, `<PicksHidden>`, `loadPicksWindow` | P5 Task 2 | 4/7B (Tasks 10, 11, 13), P6, 9.1/9.2 (docs only, builds none) |
| `lib/server/season-param.ts`: `parseSeasonParam(raw, currentYear?, extra?)`; `selectableSeasons` | P3 Task 2 | 4/7A `/api/scoring` (creates exactly that signature if P3 is not merged yet), P5, P6 routes |
| `lib/server/current-season.ts`: `extraSeasons()`, `currentSeason()`; `useYear().currentYear`, `useYear().seasons` | 9.5 Task 3 | P3 (`parseSeasonParam`, strip, selector), P6 (`/continue`, home CTA) |
| `/continue` route, `nextAfterSignIn`, new `signInHref` | P6 Task 5 | 9.2B `EasyModeOffer` (`next`) |
| `GET /api/scoring` (`SeasonPayload`, hidden until lock) | 4/7A Task 3 | 4/7B |
| `GET /api/bracket`, `SeasonBracket`, `GameCard` `matchup` | P5 Tasks 3–4 | P6 |
| `ScoreboardStrip`, `useScoreboard`, `lib/live.ts`, `invalidateSeasonResults` | P3 Tasks 4, 7, 8 | 4/7B Task 8 (home strip's live scores), 4/7A/P5 add their keys to `invalidateSeasonResults` |
| `GamesStrip` (4.6, home only; hides `ScoreboardStrip` on `/`) | 4/7B Task 8 | — |
| Tokens, `lib/contrast.ts`, `lib/design-tokens.ts`, `components/states/{empty-state,error-state,sign-in-prompt}.tsx`, `easy:`, `tap-target`, `gap-tap` | 9.1A | UI, P3, P5, 4/7B, P6 |
| `MoreDetails` (the "More" fold; replaces 4/7's `data-secondary`) | 9.2B Task 7 | 4/7B marks `data-secondary` until then |
| `getPickState`/`groupPicks` (third argument `ReachContext` from 4/7B Task 7) | UI Task 2; changed by 4/7B | P5 bracket page (updated by 4/7B) |
| `POST /api/standings` | deleted by 4/7B Task 10 (after P3 reparses it and P5 makes it 409 before lock); `computeStandings`'s `hypothetical` option stays for P3's `buildScoreboard` | — |

## Files that will conflict, and who resolves them

The plan that merges **second** resolves the conflict, keeping both sides' behaviour.

| File(s) | Touched by | Resolved by |
|---|---|---|
| `lib/year.ts`, `tests/year.test.ts`, `lib/contexts/year-context.tsx`, `components/year-selector.tsx`, `app/layout.tsx` | 9.5, 9.1A (layout), P3, 9.2B (layout: `data-easy`), P6 (layout: Clerk redirects) | P3 (after 9.5), then 9.2B, then P6 |
| `app/(dashboard)/layout.tsx` | UI (header), P3 (strip), 9.2B | P3, then 9.2B |
| `components/game-card/*` | UI (owner), P3 (status line), P5 (`matchup`), 4/7B (dead styling, split bar), 9.2B (easy team rows) | in merge order |
| `lib/scoring.ts`, `lib/types.ts`, `db/utils/load-season.ts` | 4/7A, UI (trend timeline) | UI |
| `app/api/standings/route.ts` | 4/7A (hide guesses), P3 (parser), P5 (POST 409), 4/7B (delete POST) | P3, P5, 4/7B in turn |
| `app/(dashboard)/predictions/page.tsx` | UI (phone pass), P5 (`picks_hidden` notice), 4/7B (rewrite) | 4/7B keeps its rewrite and P5's notice |
| `app/api/picks/route.ts`, `lib/api/picks.ts`, `usePicks` | P3 (parser), P5 (`{ picks, hidden, window }`) | P5 |
| `components/navigation.tsx` | UI, P5 (Bracket), 4/7B (What if, Compare, Picks analysis), 9.2B, P6 (My picks) | in merge order; item order: Games, Bracket, My picks, …, Trends, What if, Compare, Picks analysis |
| `lib/api/query-keys.ts`, `tests/route-access.test.ts`, `README.md`, `.env.example`, `package.json` | almost every plan | in merge order (additive hunks) |
| `components/auth/{header-user-button,choose-player}.tsx`, `app/welcome/page.tsx`, `lib/access.ts`, `db/utils/pool-users.ts` | 9.2B, P6 | whichever merges second; the offer always comes before `/continue` |
| `app/(dashboard)/page.tsx` | UI, 4/7B (games strip), P6 (CTA) | 4/7B, then P6 |
| `db/mock-season/write.ts` | 9.5, P3 (live columns, Task 3 Step 3b) | P3 |
| `lib/game-sync.ts`, `db/utils/score-season-picks.ts` | Phase 2 (owner), P3 Task 1 | see "Early-winner rule" |

## Migrations

| Plan | Migration (`npx drizzle-kit generate --name …`) |
|---|---|
| Phase 2 | `cfp-slots-and-unique-picks` (0009, done) |
| P3 | `live-scores-and-sync-state` (3 nullable `games` columns, `sync_state`, `cfbd_calls`) |
| 9.2B | `easy-mode` (`users.easy_mode boolean NOT NULL DEFAULT false`) |
| 9.5, 9.1A, 4/7, UI, P5, P6 | none |

**Rule for whoever merges second** (by this schedule: 9.2B after P3): never hand-number or hand-edit a generated migration, never edit one that is on `main`. Before merging, `git fetch` and compare `db/migrations/meta/_journal.json` with `main`. If `main` gained a migration after yours was generated: delete your unpushed `.sql`, its `meta/*_snapshot.json` and its journal entry, rebase onto `main`, run `npx drizzle-kit generate --name <same name>`, then `npm run db:migrate` on your own database and `npx drizzle-kit check && npx drizzle-kit generate` → "No schema changes". (Drizzle skips a migration whose journal `when` is older than the last applied one, so an old timestamp after a newer one would never run.) Every migration stays additive so the old code keeps serving during the deploy.

## Databases (one per worktree)

All in the shared local `football-pool-postgres` container (port 5433). Rules for every plan: `.env.local` is copied from the main checkout and pointed at the worktree's own database with `sed -i ''`, never printed or committed; `verceldb` (the shared local DB) is only ever read (as a dump source); production (Neon) is never touched; every step that writes takes `docker exec football-pool-postgres pg_dump -U admin <db> > .baseline/<step>.sql` first and restores it after verifying; `npm run db:seed-mock` and `db:reset-mock` refuse any non-local `POSTGRES_URL`.

| Worktree | Database | Starts from |
|---|---|---|
| `v2-mock-season` | `fp_mock_season` | Phase 0 dump (`.baseline/db.sql`) + migrate |
| `v2-design-tokens` | `fp_design_tokens` | copy of `verceldb` + migrate |
| `v2-phase-4-7` | `fp_phase47` | Phase 0 dump + migrate (2025 stops on Jan 3) |
| `v2-phase-3` | `fp_phase3` | Phase 0 dump + migrate + seed-mock |
| `v2-independent-ui` | `fp_independent_ui` | copy of `verceldb` + migrate + seed-mock |
| `v2-phase-5` | `fp_phase5` | copy of `verceldb` + migrate + seed-mock |
| `v2-easy-mode` | `fp_easy_mode` | copy of `verceldb` + migrate + seed-mock |
| `v2-phase-6` | `fp_phase6` | copy of `verceldb` + migrate + seed-mock |

Drop a worktree's database only after its branch is merged and the owner agrees.

## Test data and "current season" locally

One mechanism, owned by 9.5:
- The Test season is **2099** (`MOCK_SEASON`, label "Test season", config `config/seasons/mock.ts`, never in `seasonConfigs`). `extraSeasons()` is `[2099]` only against a local database; the year selector lists it last and `parseSeasonParam` accepts it, so production and previews never see it.
- `currentSeason()` is `getBowlYear()` unless, against a local database, `POOL_CURRENT_SEASON` names a valid season (2099, or a real one such as 2025). The root layout passes it to `YearProvider` as `currentYear`; server code (`/continue`, routes' default year) calls it directly. This is how 9.3 (P6) and the live strip (P3) are tested locally. Auto-sync keeps the real `getBowlYear()` and refuses 2099 explicitly.
- `npm run db:seed-mock` = locked and partly played (finals, two in progress, upcoming, placeholders); `-- --open` = picks open. After P3 merges, the seed also writes the live columns.

## Early-winner rule (3.2 bug) — recommendation

Put "no winner until CFBD says the game is complete" into Phase 2 now, as a small follow-up task before Phase 2 merges, instead of P3 Task 1 editing Phase 2's files later. As built (`57f7aec`), `winnerFromScore` only compares points and `planGameSync` sets `winningTeamId` for API games regardless of `completed`; the fix is `api.completed && scored ? winnerFromScore(…) : null` for API games, plus `scoreSeasonPicks` scoring only `is_complete AND winning_team_id IS NOT NULL` and clearing points of unfinished games in open seasons, with P3 Task 1's three tests. Reasons: Phase 2 owns both files and is still executing; 9.5's seed and 4/7A's scoring tests (wave 1) otherwise build on the old rule; it removes P3's only edit of Phase 2 code. P3 Task 1 already says to skip what Phase 2 shipped.

## Open questions for the owner

Deduplicated across all plans. Questions the spec already answers are left out (lock at the first kickoff: "every pick locks before the first bowl kicks off"; others' picks hidden "for everyone", admins included; buttons as well as swipe on the bracket (9.2); five highlighted trend players, "CFP only" as season totals, no bottom tab bar, one game card (owner decisions 2026-11-29); muted text darkened for AA (9.2's AA rule)). Each item gives the default the plans assume.

**Live scores**
1. **CFBD plan size.** Default: free tier (1,000 calls a month), so live scores refresh every 5 minutes instead of the spec's ~2; set `LIVE_SYNC_MINUTES=2` and `CFBD_MONTHLY_CALLS` for a paid tier. (P3)
2. **Vercel cron during bowl season** (spec: optional). Default: none; visits are enough. (P3)
3. **Two strips:** a live-scores strip under the header on every page, and on the home page a swipeable games-by-day strip that also carries the live scores (the live strip hidden there). Default: yes. (P3, 4/7)
4. **Live strip while viewing a past season.** Default: hidden. (P3)
5. **A game CFBD's scoreboard calls final before its game list does.** Default: the chip says "Final" at once; points follow in the same sync. (P3)

**Picks and the bracket**
6. **When picks open.** Default: as soon as the season has any game in the database, so bowls can be picked before the bracket is announced. (P6)
7. **Picks page order.** Default: bowls, then the playoff, tiebreaker last. (P6)
8. **Changing an earlier playoff pick** clears every later pick it no longer fits, including one whose opponent becomes unknown, and including picks that came from the CSV; each is named on screen. Default: yes. (P5, P6)
9. **Tiebreaker range** 0–200, whole numbers. Default: yes. (P6)
10. **Who has picked (not what) is visible before lock** in the players list and standings. Default: fine to show. (P5, 4/7)

**Analytics**
11. **Crossing out a pick:** only when the picked team can no longer win that game; when only the opponent is out, the pick stays alive with "Ohio State is out. Your pick can still win." Default: yes. (4/7)
12. **Menu names** "What if", "Compare", "Picks analysis", visible to everyone. Default: yes. (4/7)
13. **"Clinched" and "Can't win" are about first place only.** Default: first place only; say if the pool pays more places. (4/7)
14. **Compare up to 3 other players at once.** Default: 3. (4/7)

**Bigger text and buttons**
15. **The setting is applied on `<html>` by the root layout** (so `/welcome` and sign-in follow it too), not the dashboard layout the spec names. Default: yes. (9.2)
16. **A cookie from signed-out browsing does not override an account that has the setting off** (copied only when the account first gets a player). Default: the account wins. (9.2)
17. **Signed-out visitors on phones find the switch at the bottom of the menu**, in the header from tablet width up. Default: yes. (9.2)
18. **The account button stays Clerk's avatar without a word on phones.** Default: yes; its menu items are words. (9.2)
19. **In easy mode, team rows are white with a team-color edge** instead of a full team-color fill (most team colors cannot reach the AAA contrast the setting promises). Default: yes. (9.2)

**Local test season**
20. **One made-up season, 2099, shown as "Test season"**, with fictional team names and no logos, switched between "picks open" and "partly played" by one command. Default: yes. (9.5)
21. **The mock season's config ships in the app bundle as an inert object** (no data, script or menu entry reaches production). Default: acceptable. (9.5)
