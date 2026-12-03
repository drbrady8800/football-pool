# Phase 6 — Pick on the Website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Players make and change their bowl picks, playoff bracket and tiebreaker on one phone-friendly page, one tap per game, saved as they go and locked at the first kickoff; and a player who signs in with no picks for an open season lands straight on that page.

**Architecture:** One pure function, `planPickSave` (`lib/pick-sheet.ts`), turns "the stored sheet + these taps" into rows to upsert and delete plus the picks it cleared; the server runs it inside a transaction behind `PUT /api/picks/me`, and the client runs the same function for an instant optimistic update. `/picks` is a client page over `GET /api/picks/me`, Phase 5's `GET /api/bracket` and `useGames`. After sign-in, Clerk returns through `/continue`, a route handler that decides once between the picks page and where the person was going.

**Tech Stack:** Node 26, Next.js 16.4, React 19.3, TypeScript 7, Tailwind 4, Drizzle 0.45 on `pg`, TanStack Query 5 (mutation `scope` for serial saves), Clerk, `node:test` via `tsx`. No new dependencies, no migration.

**Spec:** `docs/v2-plan.md` — Phase 6 and its owner note, 5.3's owner note, 9.2 (always-on rules), 9.3, 9.4, 9.5, "Owner decisions" (site picks beat CSV; pick lock before the first bowl; others' picks hidden until lock; deadline as a countdown). Builds on `docs/superpowers/plans/2026-12-02-phase-5-bracket.md` (all of its Interfaces), the Phase 2 plan (`picks.source`, unique (user, game) and (user, season), `revalidateTag(seasonTag(season), { expire: 0 })` after writes, Task 11 year rules) and the independent UI plan (`GameCard`, tokens, `SeasonLink`).

## Global Constraints

- **Runs after Phase 5 is merged** (or stacked on `v2-phase-5` if it is not, saying so in the PR). If `lib/user-bracket.ts`, `lib/pick-lock.ts` (with `picksWindow`) or `GET /api/bracket` is missing, stop and report. The lock rule is the shared `lib/pick-lock.ts` (Phase 4/7 plan's `getLockAt`/`isLocked` plus Phase 5's `picksWindow`); never a second one. Routes parse `?year=` with Phase 3's `parseSeasonParam` (merged before this plan; it also accepts the local Test season).
- **Worktree and its own database**, as in the Phase 5 plan with `6` for `5`: `.worktrees/v2-phase-6`, branch `v2-phase-6`, database `fp_phase6` copied read-only from `verceldb`, `.env.local` pointed at it by `sed` without printing it, then `npm run db:migrate && npm run db:seed-mock`. Every DB-writing step dumps to `.baseline/<step>.sql` first and restores after verifying. `$MOCK` (= 2099, "Test season"), `npm run db:seed-mock -- --open` (picks open) and the "2-minute lock" SQL are as in the Phase 5 plan. Copy that shows a season name uses `seasonLabel(season)`, so 2099 reads "Test season".
- **Clerk dev accounts** for tests: `name+clerk_test@example.com`, verification code `424242`. A fresh account is unlinked; choose a mock player on `/welcome` to become them.
- Spec, verbatim: "lock each game at kickoff (server-enforced)" as decided by the owner: "every pick locks before the first bowl kicks off" (Phase 5 `picksWindow`, built on the shared `isLocked`). "Site picks beat CSV": every write here sets `source: 'site'`. "Tapping a team picks it and immediately places it in the next round's game; the championship fills from the semifinal picks. Changing an earlier pick updates the later games it fed; any later pick that no longer fits is cleared with a plain message (\"Your Quarterfinal pick Texas was removed because you changed your First Round pick\"), never silently." "Bowls and the bracket on one simple, scrollable page on a phone, with progress (\"27 of 41 picked\") and the tiebreaker score last."
- 9.3, verbatim: "After sign-in or after choosing a player, if picks for the current season are open and the player has made none, go to the picks page for that season (with the year kept, 3.1). This wins over the usual return-to-where-you-were; once they have any pick, or picks are locked, sign-in returns them where they were. Once per sign-in, never a loop."
- **9.2 always-on rules, every UI step:** WCAG AA contrast; plain words on every button and label ("Save tiebreaker", never an icon alone); no hover-only or gesture-only actions; "Saved" after every change; plain-language errors that say what to do next; the deadline as a countdown only (Phase 5 `<LockCountdown>`); works at 200% zoom. If the 9.1/9.2 plan (`2026-12-02-phase-9-design-and-easy-mode.md`) has landed: use its `easy:` variant (picks grid one column), `tap-target`/`gap-tap` utilities (44px, 56px in easy mode) and its state components (`EmptyState`, `ErrorState`, `SignInPrompt`) for the signed-out, unlinked, empty and error states instead of new markup; that plan builds no second countdown or save status, these are ours.
- **Frontend (owner):** implementers of Tasks 3 and 4 invoke the `frontend-design` skill (Skill tool) before writing UI code; the "Design" section is final, use the skill to execute and critique from screenshots. Mobile-first: playwright-cli at 320, 375 and 1280px, no horizontal scroll. Tokens from the UI plan (or 9.1 if it replaced them); no new hex values; goldenrod stays the stake chip's. One game card everywhere: the UI plan's `GameCard` with Phase 5's `matchup`, no second card.
- Phase 1/2 rules: `export const METHOD = withX(...)`, listed in `tests/route-access.test.ts`; player writes are `withUser`; the player is always the signed-in viewer's own row, never an id from the request; `email`, `isAdmin`, `clerkUserId` never reach the browser; years through `parseYear`/`useYearHref`; pure modules use `import type` from `db/` and no `server-only`/`process.env`.
- Copy: sentence case, plain verbs, no middle dots, no `→` after link text. 2 spaces, no trailing commas, no `npm run prettier`. Every task ends with `npm test && npm run typecheck` passing and a commit; Tasks 3–6 also `npm run build`.

## Deliberate behavior changes

1. A player can delete their own playoff picks, only by changing an earlier pick before lock and only those the change no longer fits; each is named to them. This is the one exception to Phase 2's "no code path may delete a pick". A CSV pick touched on the site becomes a site pick.
2. Sign-in and choosing a player return through `/continue`; `signInHref` changes shape and `safeReturnPath` refuses `/continue`.
3. The account menu's `Your picks` opens `/picks` (the player page still lists them after lock).

## Review Focus

1. **A tap after the lock** (page left open past the countdown, or a slow phone): the server refuses with 409, the page says nothing was saved and why, flips to read-only, and no row changed. → Tasks 2 and 3.
2. **Quick taps and two tabs.** Changing a first-round pick twice in a second, or in two tabs: saves run one after another, the final rows equal the last tap, and every cleared pick is reported from the server's answer, not a stale guess. → Task 1 (several choices in one call), Task 2 (advisory lock), Task 3 (mutation scope).
3. **Re-tapping your current pick, or a pick that came from the CSV:** no duplicate row, nothing cleared, the CSV pick becomes a site pick; an unchanged site pick writes nothing. → Task 1.
4. **The network drops mid-save:** the card goes back to what is stored, the bar says `Not saved` and what to do, tapping again retries. → Task 3.
5. **9.3 edge cases:** a player whose only entry is a tiebreaker, a locked or not-yet-open season, an unlinked account, a crafted `?to=/continue…` and a `to` on another site: never sent to picks wrongly, never a loop, never off-site. → Task 5.

## File Structure

| File | Responsibility |
|---|---|
| `lib/pick-sheet.ts` (new) | Pure: plan a save, parse a request, progress, messages |
| `db/utils/pick-sheet.ts` (new) | Load a player's sheet; save it in one transaction; "has any pick" |
| `app/api/picks/me/route.ts` (new) | `GET`/`PUT` the signed-in player's sheet |
| `lib/api/pick-sheet.ts`, `lib/api/hooks/use-pick-sheet.ts` (new) | Client fetch, query, optimistic serial save |
| `app/(dashboard)/picks/page.tsx`, `components/picks/{pick-sheet,pick-status-bar,bowl-picks,playoff-picks,tiebreaker-field,cleared-notice,picks-cta}.tsx` (new) | The picks page and its entry points |
| `app/continue/route.ts` (new); `lib/server/current-season.ts` (9.5's `currentSeason()`) | After sign-in: picks page or back where they were |

---

### Task 1: Save rules (pure)

**Files:**
- Create: `lib/pick-sheet.ts`
- Test: `tests/pick-sheet.test.ts`

**Interfaces:**
- Consumes: `applyBracketPick`, `pickedLoser`, `SlotWinners`, `ClearedPick` (Phase 5 Task 1); `BracketSlot`, `CfpSlot`; `isUuid` (`lib/utils.ts`).
- Produces from `@/lib/pick-sheet`:

```ts
type SheetGame = { id: string; cfpSlot: number | null; homeTeamId: string | null; awayTeamId: string | null };
type StoredPick = { gameId: string; winningTeamId: string; losingTeamId: string; source: "csv" | "site" };
type PickChoice = { gameId: string; winningTeamId: string };
type ClearedGamePick = ClearedPick & { gameId: string };          // slot, team (id), because, gameId
type PickSaveCode = "bad_request" | "bad_score" | "unknown_game" | "not_ready" | "not_playing" | "not_open" | "locked";
type PickSavePlan = { upserts: Omit<StoredPick, "source">[]; deletes: string[]; cleared: ClearedGamePick[]; picks: StoredPick[] }; // picks = the sheet after saving
planPickSave(input: { bracket: BracketSlot[] | null; games: SheetGame[]; stored: StoredPick[]; choices: PickChoice[] }):
  { ok: true; plan: PickSavePlan } | { ok: false; code: PickSaveCode; gameId: string }
parsePickSaveBody(body: unknown): { choices: PickChoice[]; score?: number } | null
pickProgress(games: SheetGame[], picks: { gameId: string }[]): { picked: number; total: number; label: string }
pickSaveMessage(code: PickSaveCode | "network"): string
```

- `bracket` is the id bracket (`SeasonBracket.slots`). Choices apply in order; a bowl choice must be one of the game's two known teams; a playoff choice goes through `applyBracketPick` on the winners so far (stored winners are the start; they are not pruned first, so nothing disappears without a choice causing it). Result rows: every chosen game (even if unchanged, unless it is already a site pick with the same winner and loser) and every playoff pick whose loser changed are upserts; playoff picks no longer in the winners are deletes and are in `cleared`. `parsePickSaveBody`: an object with `choices` (array of 1–100 `{ gameId, winningTeamId }` UUIDs, no game twice) and/or `score` (integer 0–200); anything else, or neither, → null.

- [ ] **Step 1: Write the failing tests** in `tests/pick-sheet.test.ts`. Build fixtures from the 2025 config: `bracket = toIdBracket(config.bracket, ids)` with id = `t:<name>`, one game row per slot (`g<slot>`, teams set for slots 1–4 only) and one bowl `b1` (`t:Duke` vs `t:Navy`).

```ts
test("bowl: winner and loser from the game; a team not in it is refused", () => {
  const r = plan([], [{ gameId: "b1", winningTeamId: "t:Navy" }]);
  assert.deepEqual(r.ok && r.plan.upserts, [{ gameId: "b1", winningTeamId: "t:Navy", losingTeamId: "t:Duke" }]);
  assert.deepEqual(plan([], [{ gameId: "b1", winningTeamId: "t:Miami" }]), { ok: false, code: "not_playing", gameId: "b1" });
  assert.deepEqual(plan([], [{ gameId: "zz", winningTeamId: "t:Navy" }]), { ok: false, code: "unknown_game", gameId: "zz" });
});
test("one tap, then the next round in the same call", () => {
  const r = plan([], [{ gameId: "g2", winningTeamId: "t:Miami" }, { gameId: "g5", winningTeamId: "t:Miami" }]);
  assert.deepEqual(r.ok && r.plan.upserts.find((u) => u.gameId === "g5"), { gameId: "g5", winningTeamId: "t:Miami", losingTeamId: "t:Ohio State" });
  assert.deepEqual(plan([], [{ gameId: "g5", winningTeamId: "t:Ohio State" }]), { ok: false, code: "not_ready", gameId: "g5" });
});
test("changing a first-round pick deletes and names the later picks it fed, and re-points the loser of one that still fits", () => {
  const stored = site({ g2: ["t:Miami", "t:Texas A&M"], g5: ["t:Miami", "t:Ohio State"], g9: ["t:Miami", "t:Ole Miss"], g8: ["t:Ole Miss", "t:Georgia"], g3: ["t:Ole Miss", "t:Tulane"] });
  const r = plan(stored, [{ gameId: "g2", winningTeamId: "t:Texas A&M" }]);
  assert.ok(r.ok);
  assert.deepEqual([r.plan.deletes, r.plan.cleared.map((c) => [c.gameId, c.team, c.because])], [["g5", "g9"], [["g5", "t:Miami", 2], ["g9", "t:Miami", 2]]]);
  const r2 = plan(site({ g2: ["t:Miami", "t:Texas A&M"], g5: ["t:Ohio State", "t:Miami"] }), [{ gameId: "g2", winningTeamId: "t:Texas A&M" }]);
  assert.deepEqual(r2.ok && r2.plan.upserts.find((u) => u.gameId === "g5")?.losingTeamId, "t:Texas A&M");
});
test("re-tapping: a CSV pick becomes a site pick; an unchanged site pick writes nothing", () => {
  const csv = [{ gameId: "b1", winningTeamId: "t:Navy", losingTeamId: "t:Duke", source: "csv" as const }];
  assert.equal(ok(plan(csv, [{ gameId: "b1", winningTeamId: "t:Navy" }])).upserts.length, 1);
  const same = [{ ...csv[0], source: "site" as const }];
  assert.deepEqual(ok(plan(same, [{ gameId: "b1", winningTeamId: "t:Navy" }])), { upserts: [], deletes: [], cleared: [], picks: same });
});
test("request body", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  assert.deepEqual(parsePickSaveBody({ score: 51 }), { choices: [], score: 51 });
  for (const bad of [null, {}, { score: 201 }, { score: -1 }, { score: 1.5 }, { score: "40" }, { choices: [] },
    { choices: [{ gameId: id, winningTeamId: "x" }] }, { choices: [{ gameId: id, winningTeamId: id }, { gameId: id, winningTeamId: id }] }])
    assert.equal(parsePickSaveBody(bad), null, JSON.stringify(bad));
});
test("progress and messages", () => {
  assert.equal(pickProgress(games41, picks27).label, "27 of 41 picked");
  assert.equal(pickSaveMessage("locked"), "Picks are locked. The first game has started, so this pick was not saved.");
});
```

  (`plan`, `site`, `ok`, `games41`, `picks27` are small local helpers.)
- [ ] **Step 2: Run** `npm test` → FAIL, module missing.
- [ ] **Step 3: Implement `lib/pick-sheet.ts`.** Messages, exact:

| Code | Text |
|---|---|
| `locked` | `Picks are locked. The first game has started, so this pick was not saved.` |
| `not_open` | `Picks for this season are not open yet.` |
| `not_ready` | `Pick the games that lead to this one first.` |
| `not_playing` | `That team is not in this game in your bracket. Tap one of the two teams shown.` |
| `unknown_game` | `This game is not part of this season's picks. Reload the page.` |
| `bad_score` | `Enter the total points as a whole number from 0 to 200.` |
| `bad_request` | `That pick could not be read. Reload the page and try again.` |
| `network` | `Not saved. Check your internet connection, then tap your pick again.` |

- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: pick save rules"`

---

### Task 2: The player's pick sheet API

**Files:**
- Create: `db/utils/pick-sheet.ts`, `app/api/picks/me/route.ts`
- Modify: `tests/route-access.test.ts` (`tests/picks-visibility.test.ts` must pass unchanged: `db/utils/pick-sheet.ts` calls `picksWindow`)

**Interfaces:**
- Consumes: Task 1; `loadPicksWindow`, `picksWindow`, `PicksWindow` (Phase 5 Task 2); `loadSeasonBracket` (Phase 5 Task 3); `seasonTag` (Phase 2 Task 9); `withUser`; `parseYear` (Phase 2 Task 11).
- Produces:

```ts
type PickSheet = { season: number; window: PicksWindow; picks: StoredPick[]; score: number | null; savedAt: string | null }; // savedAt: latest submittedAt of a site pick
class PickSaveError extends Error { code: PickSaveCode; gameId: string | null }
loadPickSheet(userId: string, season: number): Promise<PickSheet>
savePickSheet(userId: string, season: number, body: { choices: PickChoice[]; score?: number }): Promise<{ sheet: PickSheet; cleared: ClearedGamePick[] }>
// GET /api/picks/me?year= -> { sheet }                                  withUser
// PUT /api/picks/me?year= body as parsePickSaveBody -> { sheet, cleared } withUser
//   errors { error: pickSaveMessage(code), code, gameId? }: 400 bad_request|bad_score|unknown_game|not_ready|not_playing, 409 not_open|locked
```

- `savePickSheet` is one `db.transaction`: `pg_advisory_xact_lock(hashtext('picks:' || userId || ':' || season))`; load the season's games (with `gameDate`), the bracket, the user's stored picks; `picksWindow(season, games, new Date())` inside the transaction → `not_open`/`locked` throw; `planPickSave`; insert/update with `onConflictDoUpdate` on (user_id, game_id) setting winner, loser, `source: 'site'`, `submittedAt: new Date()`, `season`; delete `plan.deletes` for this user only; score upsert on (user_id, season) with `source: 'site'`. After commit: `revalidateTag(seasonTag(season), { expire: 0 })`. Then `loadPickSheet`.

- [ ] **Step 1: Failing test.** Add `"picks/me": { GET: "withUser", PUT: "withUser" }` to `EXPECTED`. `npm test` → FAIL.
- [ ] **Step 2: Implement** both files. Bad year → `parseSeasonParam`'s 400; body that `parsePickSaveBody` rejects → 400 `bad_request` (`bad_score` when only the score is wrong).
- [ ] **Step 3: Run** `npm test && npm run typecheck` → PASS.
- [ ] **Step 4: Verify** (dump; `npm run db:seed-mock -- --open`; restore after). Signed in as `Mock No Picks` (player A) (browser DevTools `fetch`, game ids from `GET /api/bracket?year=$MOCK`):
  - `PUT` slot 2 then slot 5 for the same team → 200; `GET` shows both, `source: "site"`. `PUT` slot 2 to the other team → `cleared` names slot 5's game; the row is gone in SQL (`select … from picks where user_id = '<A>'`).
  - `PUT { score: 51 }` → 200, score 51. `{ score: 300 }` → 400 `bad_score`. A bowl winner not in the game → 400 `not_playing`.
  - Two `PUT`s fired together from two tabs (`Promise.all`) → both 200, rows equal the later one, no duplicate (`count(*)` per game = 1).
  - Signed out → 401; unlinked account → 403; there is no way to name another player.
  - 2-minute lock SQL, wait → `PUT` → 409 `locked`, no row changed (compare with a dump).
  - `npm run db:check-brackets` → OK after all of the above.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: save a player's picks on the site"`

---

### Task 3: The picks page: bowls, tiebreaker, status, states and ways in

**REQUIRED:** invoke `frontend-design` before writing code; the Design below is final.

**Files:**
- Create: `app/(dashboard)/picks/page.tsx`, `components/picks/{pick-sheet,pick-status-bar,bowl-picks,tiebreaker-field,picks-cta}.tsx`, `lib/api/pick-sheet.ts`, `lib/api/hooks/use-pick-sheet.ts`
- Modify: `lib/api/query-keys.ts`, `components/navigation.tsx` (`My picks` after `Bracket`), `components/auth/header-user-button.tsx` (`Your picks` → `/picks`), `app/(dashboard)/page.tsx` (CTA), `app/(dashboard)/leaderboard/[userId]/page.tsx` (the `// Phase 6` link)

**Interfaces:**
- Consumes: Tasks 1–2; `useSeasonBracket`, `<LockCountdown>`, `GameCard` (Phase 5 / UI plan); `useGames`, `useViewer`, `signInHref`, `useYearHref`.
- Produces:

```ts
queryKeys.picks.me(season) -> ["picks", season, "me"]   // under picks.all, so invalidateSeason covers it
getPickSheet(year): Promise<PickSheet>; putPickSheet(year, body): Promise<{ sheet: PickSheet; cleared: ClearedGamePick[] }>
usePickSheet(season: number): UseQueryResult<PickSheet>
useSavePicks(season: number): {
  pick(choice: PickChoice): void; saveScore(score: number): void;
  status: "idle" | "saving" | "saved" | "error"; error: string | null;
  cleared: ClearedGamePick[]; lastAdvance: { slot: CfpSlot; teamId: string } | null; dismissCleared(): void }
```

- `useSavePicks`: `useMutation` with `scope: { id: \`pick-sheet-${season}\` }` (serial). `onMutate`: cancel the sheet query, snapshot, run `planPickSave` on the cached sheet and cached bracket, write the planned `picks` into the cache, set `cleared` from the local plan. `onSuccess`: write the server's `sheet`, replace `cleared` with the server's, invalidate `["standings", season]` and `["users"]`. `onError`: restore the snapshot, `error = ApiError` message (server text) or `pickSaveMessage("network")`; on `locked` also refetch the sheet so the page turns read-only. `status` goes `saved` after the last queued save succeeds.

**Design:**
- **Page order, one column of sections on a phone:** status bar (sticky under the header), `Bowl games`, `The playoff` (Task 4; until then a placeholder sentence), `Tiebreaker` last. Section headings `font-display` 24px, left aligned. Bowl cards two columns (UI plan grid; one column under `data-easy`), date order, each a `GameCard` with `selection`; tapping a team saves it at once.
- **Status bar** (`role="region"`, `aria-label="Your progress"`): line 1, `font-display` 22px, `pickProgress(...).label`; at the right the save state: `Saving` (spinner), `Saved` (lucide `Check`, turf), or `Not saved` (miss) — `aria-live="polite"`. Line 2, `<LockCountdown window={sheet.window} />`. Under it a 4px track (`drained`) with an `ink` fill for the share picked. When something is unpicked, a link button `Next game to pick` scrolls to the first unpicked card and focuses its first team row. Errors appear as a full sentence under the bar (`role="alert"`), staying until the next successful save.
- **Tiebreaker:** label `Total points in the championship game`, help `Both teams' points added together. It only breaks ties.`, a 56px number input (`inputMode="numeric"`, no spinner), and a button `Save tiebreaker` (Enter also saves). After saving: `Saved` beside the button. Invalid → the `bad_score` text under the field.
- **Locked:** the bar reads `Picks are locked` and links `See everyone's picks on the bracket` (`/bracket?year=`); cards show your picks with their states (UI plan `pick`), nothing selectable, tiebreaker as text.
- **Other states:** signed out → `Sign in to make your picks.` with a `Sign in` button (`signInHref` of this page); unlinked → `Choose your player to make picks.` linking `/welcome?from=…`; window `none` → `Picks for {year} open once the bowl games are set.`; loading → skeleton cards in the same grid; load error → `Couldn't load your picks. Reload the page to try again.`
- **Ways in:** nav item `My picks`; account menu `Your picks` → `/picks`; on `/`, `<PicksCta>` while the current-year window is open: player with picks missing → `Make your picks` heading, `{label}.` plus the countdown, button `Make my picks`; signed out → the same heading and a `Sign in to make your picks` button; nothing when complete or locked. Own player page before lock: `Change my picks` link.

- [ ] **Step 1: Client API and hooks**, then the page and components per Design. Every link through `useYearHref`/`SeasonLink`.
- [ ] **Step 2: Run** `npm test && npm run typecheck && npm run build` → PASS.
- [ ] **Step 3: Verify** with playwright-cli at 320, 375 and 1280px and 200% zoom (dump; `npm run db:seed-mock -- --open`; restore after), as `Mock No Picks`:
  - Tap a bowl team → filled at once, `Saving` then `Saved`, progress `1 of N picked`; reload → still there.
  - DevTools offline, tap → card goes back, `Not saved…` sentence; online, tap again → `Saved`.
  - Tiebreaker `abc`/`300` → the `bad_score` text; `51` → `Saved`.
  - 2-minute lock SQL; keep the page open past zero → bar `Picks are locked`, cards read-only; a tap queued just before → the `locked` text, nothing saved (SQL).
  - Signed out, unlinked, `?year=2026` (none), `?year=2025` (locked, read-only own picks) each show their sentence; home CTA appears and disappears as described; nav `My picks` lit on the page.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "feat: picks page with autosave, progress and countdown"`

---

### Task 4: One-tap bracket picking (9.4)

**REQUIRED:** invoke `frontend-design` before writing code; the Design below is final.

**Files:**
- Create: `components/picks/{playoff-picks,cleared-notice}.tsx`
- Modify: `components/picks/pick-sheet.tsx`

**Interfaces:**
- Consumes: `useSavePicks` (`pick`, `cleared`, `lastAdvance`, `dismissCleared`); `bracketTreeColumns`, `roundHeading`, `nextSlot`, `clearedPickMessage`, `playerBracket`, `placeholderLabel`, `resolveMatchups`; `GameCard` `matchup` + `selection`.
- Produces: `<PlayoffPicks season sheet bracket locked />`, `<ClearedNotice cleared teams onDismiss />`. `useSavePicks.lastAdvance` is set in `onMutate` for a playoff pick: `{ slot: nextSlot(...), teamId }`, or `{ slot: 11, teamId }` for the championship.

**Design:**
- **The one bold move: your team moves on.** Tapping a team fills its row with the team colour (UI plan's picked row) and, in the same frame, the same team appears in its next-round card; that new row's colour fills in left to right over 300ms (`motion-safe` only; instant otherwise). Nothing else animates.
- Under the tapped card, one line (`aria-live="polite"`): `Miami moves on to the Quarterfinal.` (`Semifinal`, `Championship`; for slot 11 `Miami is your champion.`) and a link button `Show me` that scrolls to and focuses the next card. Plain words, so it works for someone whose next card is off-screen.
- Sections `First round`, `Quarterfinals`, `Semifinals`, `Championship` (`roundHeading`), cards in `bracketTreeColumns` order, two columns like bowls, the championship card full width. Each card: `GameCard` with `matchup` from `resolveMatchups(bracket.slots, playerBracket(...))`: known teams selectable; an unknown side is a placeholder row (`placeholderLabel`) and the card shows `Pick the games before this one first.` instead of selection.
- **Cleared picks are never silent:** `<ClearedNotice>` directly under the tapped card, `role="status"`, 4px `miss` left edge, one `clearedPickMessage` line per cleared pick (team names from `bracket.teams`), and an `OK` button that dismisses it. Each cleared card also gets the line `Pick again` until it is picked. The notice stays until `OK` or the next tap.
- `bracket: null` → `The playoff games show up here once the bracket is announced.` (`no_bracket`) or `The playoff games are not set up yet. Check back soon.` (`not_set_up`); progress counts only the games that exist.

- [ ] **Step 1: Build** both components and place the section between bowls and the tiebreaker.
- [ ] **Step 2: Run** `npm test && npm run typecheck && npm run build` → PASS.
- [ ] **Step 3: Verify** with playwright-cli at 320 and 375px and 200% zoom (dump; `npm run db:seed-mock -- --open`; restore after), as `Mock No Picks`:
  - Fill the whole bracket with one tap per game: each pick appears in the next card at once; `Show me` lands on it; the championship line says `… is your champion.`; progress reaches `N of N picked`.
  - Change a first-round pick whose team you carried to the championship → notice lists the Quarterfinal, Semifinal and Championship picks by name, in that order, each `because you changed your First Round pick`; those cards say `Pick again`; a later pick that still fits stays and its opponent changes.
  - Same change, quickly twice → final state is the second tap; the notice matches the server's answer.
  - Keyboard only: every team row reachable and pickable with Enter/Space; screen reader (VoiceOver quick check) announces the move-on line.
  - `npm run db:check-brackets` → OK.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "feat: one-tap bracket picking"`

---

### Task 5: Straight to your picks after sign-in (9.3)

**Files:**
- Create: `app/continue/route.ts`
- Modify: `lib/access.ts`, `tests/access.test.ts`, `db/utils/pick-sheet.ts`, `app/layout.tsx`, `app/sign-in/[[...sign-in]]/page.tsx`, `components/auth/choose-player.tsx`, `app/welcome/page.tsx`, `.env.example`

**Interfaces:**
- Consumes: `loadPicksWindow`, `PicksWindow` (type only in `lib/access.ts`); `getViewer`; `currentSeason()` (created by 9.5 Task 3 in `lib/server/current-season.ts`; if not merged yet, create exactly that function there).
- Produces:

```ts
// lib/access.ts (pure; `import type` only)
nextAfterSignIn(args: { to: string | null | undefined; window: PicksWindow | null; hasPicks: boolean }): string
  // window open and !hasPicks -> `/picks?year=${window.season}`; else safeReturnPath(to)
signInHref(path: string): string   // now `/sign-in?redirect_url=` + encodeURIComponent(`/continue?to=${encodeURIComponent(safeReturnPath(path))}`); "/" -> `/sign-in?redirect_url=%2Fcontinue`
safeReturnPath                     // also refuses /continue
// db/utils/pick-sheet.ts
hasAnyPicks(userId: string, season: number): Promise<boolean>   // a pick on a game of the season, or a tiebreaker
// lib/server/current-season.ts (9.5)
currentSeason(): number   // getBowlYear(); on a local database, POOL_CURRENT_SEASON when parseYear accepts it, so $MOCK can be "current"
// GET /continue?to= : player -> nextAfterSignIn({ to, window: loadPicksWindow(currentSeason()), hasPicks }); otherwise safeReturnPath(to). 303, Cache-Control no-store.
```

- "Once per sign-in": `/continue` is reached only from Clerk's redirect after signing in or up, and from choosing a player; nothing else links to it, and `safeReturnPath` refuses it, so it can never be a return target. The picks page never redirects.

- [ ] **Step 1: Failing tests** in `tests/access.test.ts`:

```ts
const open = { season: 2026, state: "open", locksAt: "2026-12-19T23:00:00.000Z" } as const;
test("no picks in an open season: the picks page wins over the return path", () => {
  assert.equal(a.nextAfterSignIn({ to: "/games?year=2024", window: open, hasPicks: false }), "/picks?year=2026");
});
test("otherwise back where they were", () => {
  assert.equal(a.nextAfterSignIn({ to: "/games?year=2024", window: open, hasPicks: true }), "/games?year=2024");
  assert.equal(a.nextAfterSignIn({ to: "/games", window: { ...open, state: "locked" }, hasPicks: false }), "/games");
  assert.equal(a.nextAfterSignIn({ to: "/games", window: { season: 2026, state: "none", locksAt: null }, hasPicks: false }), "/games");
  assert.equal(a.nextAfterSignIn({ to: null, window: null, hasPicks: false }), "/");
});
test("never a loop, never off-site", () => {
  for (const to of ["/continue", "/continue?to=%2Fcontinue", "//evil.com", "https://evil.com/x"])
    assert.equal(a.nextAfterSignIn({ to, window: null, hasPicks: true }), "/", to);
  assert.equal(a.safeReturnPath("/continue?to=/games"), "/");
});
test("sign-in returns through /continue and keeps the year", () => {
  assert.equal(a.signInHref("/games?year=2024"), `/sign-in?redirect_url=${encodeURIComponent(`/continue?to=${encodeURIComponent("/games?year=2024")}`)}`);
  assert.equal(a.signInHref("/"), "/sign-in?redirect_url=%2Fcontinue");
});
```

  Update the existing `signInHref` expectations to the new shape (deliberate change 2).
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** the functions and the route. Clerk: `ClerkProvider` gets `signInFallbackRedirectUrl="/continue"` and `signUpFallbackRedirectUrl="/continue"`; `<SignIn>` gets `fallbackRedirectUrl="/continue"` and `signUpFallbackRedirectUrl="/continue"`; `.env.example` sets both `NEXT_PUBLIC_CLERK_*_FALLBACK_REDIRECT_URL=/continue`. `ChoosePlayer` success → `window.location.replace(\`/continue?to=${encodeURIComponent(returnTo)}\`)`. If the 9.1/9.2 plan's `EasyModeOffer` has landed, ChoosePlayer shows it first and this URL is its `next` (that plan expects it); it navigates there after the choice. `/welcome` for a player → `redirect(\`/continue?to=${encodeURIComponent(returnTo)}\`)`. Unlinked accounts keep Phase 1's banner (no forced `/welcome`).
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run build` → PASS.
- [ ] **Step 5: Verify** in the browser (dump; `npm run db:seed-mock -- --open`; `POOL_CURRENT_SEASON=2099` in `.env.local` via `echo >>`, never printed; restore after):
  - With 2024 selected on `/games`, `Sign in` as an account linked to a mock player with no picks → lands on `/picks?year=$MOCK`, year selector shows `$MOCK`. Sign out, sign in again from `/games?year=2024` after making one pick → back on `/games?year=2024`.
  - New account (sign up) → banner → choose a no-picks player → `/picks?year=$MOCK`. Choose a player with picks → the page they came from.
  - A player whose only entry is a tiebreaker → not sent to picks. 2-minute lock SQL, after lock → not sent.
  - Browser Back from `/picks` after the redirect does not bounce forward again; `/continue?to=/continue` and `/continue?to=//evil.com` → `/`. Google sign-in (if enabled on the dev instance) behaves like email.
  - Remove the `POOL_CURRENT_SEASON` line.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: go straight to your picks after signing in"`

---

### Task 6: README and release

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README.** "Picks": players pick on `/picks`, one tap per game, saved as they go; the playoff fills forward; changing an earlier pick removes later picks that no longer fit and says which; tiebreaker last; everything locks when the season's first game kicks off; a pick made on the site is never replaced by a CSV upload (CSV stays on `/admin` for bulk entry). "After sign-in": a player with no picks in an open season goes to `/picks`. "Local testing": `POOL_CURRENT_SEASON` (local only) makes the mock season current.
- [ ] **Step 2: Verify.** `npm test && npm run typecheck && npm run build` → pass. Whole flow on a 375px phone viewport, as someone new: sign up → choose player → land on picks → fill bowls, bracket and tiebreaker → see own picks on `/bracket` → second account cannot see them until the 2-minute lock SQL passes, then can. 200% zoom readable. With 9.2's setting on (if landed): one column, 56px targets. `npm run db:check-brackets` → OK. Restore the DB.
- [ ] **Step 3: Commit** — `git add -A && git commit -m "docs: picking on the site"`
- [ ] **Step 4: PR description** lists the deliberate behavior changes and these owner steps: in Vercel, set `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` and `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` to `/continue` (Production and Preview) so they agree with the code; no migration; do not set `POOL_CURRENT_SEASON` on Vercel (it is ignored there anyway).

---

## Cross-phase notes

- **Phase 4/7 plan:** its "Phase 6 collects the tiebreaker (7.3)" is Task 3's tiebreaker field; its countdown text becomes Phase 5's `<LockCountdown>`; its `pruneWinners` is what `planPickSave` uses underneath (through Phase 5's `pruneBracket`).
- **Phase 3 plan:** `PUT /api/picks/me` calls `revalidateTag(seasonTag(season), { expire: 0 })` as it asks; picks writes do not need its live-window check (see the Phase 5 plan's note).
- **Phase 7:** 7.1 can reuse `planPickSave` on a scenario (no DB) for instant what-ifs; 7.3 reads tiebreakers through `PickSheet.score` for the player's own and must hide others' until lock (`canSeePicks`); 7.6/7.7 get picks only through routes that load the window (`tests/picks-visibility.test.ts`).
- **Phase 8 (email receipts):** "when they save changes before lock": call the sender in `PUT /api/picks/me` after the transaction commits and after `revalidateTag`, never awaited in a way that can fail the save (spec: "a failed send never blocks saving a pick"); debounce per player, because each tap is a save. Body from `loadPickSheet(userId, season)` and `PickSheet` (team names via `GET /api/bracket`'s `teams` or a join). "Once picks lock": first request or cron after `loadPicksWindow(season).state === "locked"`, once per player per season.
- **Phase 9:** 9.1/9.2 plan: its `EasyModeOffer` navigates to `/continue?to=…` (Task 5), its account-menu toggle sits beside `Your picks`; 9.1 tokens if landed; 9.2 easy mode switches the grid to one column and the account-menu item sits beside `Your picks` in `header-user-button.tsx`; 9.5's mock season (2099, `--open` for picking, `Mock No Picks` for 9.3) is the test data; 9.5 already makes `?year=2099` valid locally and owns `currentSeason()`/`POOL_CURRENT_SEASON` (local only), which `/continue` and the home CTA use; Phase 8 must skip `@mock.invalid` addresses when sending receipts.
- **Shared files:** `lib/pick-lock.ts` (Phase 5, 4/7), `lib/access.ts` and `tests/access.test.ts` (Phase 1), `components/auth/{choose-player,header-user-button}.tsx` (Phases 1, 2, 9.2), `app/welcome/page.tsx`, `app/layout.tsx`, `app/sign-in/[[...sign-in]]/page.tsx`, `components/navigation.tsx` (UI plan, Phase 5), `app/(dashboard)/page.tsx` (UI plan, 4.6, 3.3), `app/(dashboard)/leaderboard/[userId]/page.tsx`, `lib/api/query-keys.ts`, `tests/route-access.test.ts`, `README.md`, `.env.example`.

## Open questions for the owner

1. **Lock per game or all at the first bowl?** Recommended and assumed: all at the season's first kickoff (your 2026-11-29 decision); the Phase 5 plan implements it.
2. **Page order:** bowls first, then the playoff, tiebreaker last? Recommended and assumed: yes (bowls by date; the tiebreaker sits right after the championship it is about).
3. **Clearing a later pick deletes it, even one from your CSV.** Recommended and assumed: yes, before lock and named on screen; it is the player's own choice.
4. **When do picks open?** Recommended and assumed: as soon as the season has any game in the database, so bowls can be picked before the bracket is announced; the playoff section says it is coming.
5. **Tiebreaker range 0–200, whole numbers.** Recommended and assumed: yes (no title game has come close to 200).
6. ~~Making the mock season "current" locally~~ Decided across plans: 9.5's `currentSeason()` with `POOL_CURRENT_SEASON` (local database only).
