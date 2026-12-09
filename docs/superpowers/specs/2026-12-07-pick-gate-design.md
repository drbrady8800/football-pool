# Pick gate: signed-in players must choose a player and submit picks first

Short design, 2026-12-07. Ships in PR #25 (season-2026-bowls) at the owner's request.

## Intent
Owner: a signed-in person is blocked from the site until they have chosen their player and
submitted their picks. Why: get everyone who signs in into the pool with a full sheet.

## Rules
- Applies only to **signed-in** people, only while the **current season's picks window is open**
  (`loadPicksWindow(currentSeason())` state `open`). Before it opens or after lock: no gate.
- Step 1, **no linked player** (viewer `unlinked`): every page redirects to `/welcome`.
- Step 2, **player without a submitted sheet** (`hasSubmitted(user, season)` false): every page
  redirects to `/picks?year=<season>`. A saved draft does not count.
- **Admins are exempt** (they must reach `/admin`).
- **Escape:** Sign out only. Signed-out viewing stays public, as today.
- Always allowed while gated: `/welcome`, `/picks` (current season only; another `year`
  redirects to the current one), `/sign-in`, `/continue`, `/api/*`, `/__clerk/*`, static files.
  APIs stay open: they already enforce their own access and the data is public.

## Approaches
1. **One check in `proxy.ts` (chosen).** Clerk middleware already runs before every page; add the
   gate there. Covers future pages automatically; costs one or two DB reads per signed-in page load.
2. Per-page guard helper: clear, but ~12 pages and future pages can forget it. Rejected.
3. Client-side overlay: bypassable and flashes the page. Rejected.

## Build notes (builder's calls)
- Put the decision in a pure function in `lib/access.ts` (path + viewer + window + submitted →
  redirect path or null); `proxy.ts` gathers inputs and redirects (307) only for page requests.
- Skip the DB entirely for signed-out requests and for allowed paths.
- `proxy.ts` runs on Node in Next 16; if `server-only` / `react` `cache` imports in
  `lib/server/viewer.ts` don't work there, read the Clerk user id from `auth()` and call
  `findPoolUserByClerkId` directly.
- The existing join banner and `/continue` logic stay; they now agree with the gate.
- Testing: owner rule is tests only for data-changing logic, so no new tests; run `npm test`
  and `tsc`, then check in the browser locally (2026 open): unlinked → /welcome, player
  without picks → /picks, submitted → free, admin → free, signed out → free.
