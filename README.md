# Football Pool

A pick'em pool for college bowl games and the 12-team College Football Playoff (CFP). Each player picks a winner for every game. Points go up as the playoff goes on, and a total-score guess for the championship breaks ties.

Built with Next.js 16 (App Router), React 19, TypeScript 7, Tailwind CSS 4, Postgres with Drizzle ORM, TanStack Query and Recharts. It deploys on Vercel. Game data comes from the [College Football Data API](https://collegefootballdata.com).

The roadmap is in [docs/v2-plan.md](docs/v2-plan.md).

## Scoring

| Game | Points |
| --- | --- |
| Bowl game or CFP first round | 1 |
| CFP quarterfinal | 2 |
| CFP semifinal | 3 |
| National Championship | 4 |

Each player also guesses the total score of the championship game (both teams added together). That guess earns tiebreak points:

| Guess | Points |
| --- | --- |
| Closest to the real total (shared on ties) | 4 |
| Within 5 | 3 |
| Within 10 | 2 |
| Further away | 0 |

Players with equal points are ranked by the smaller difference between their guess and the real total. If that is also equal, they are ranked by name.

A game's winner and points count only once the game is final. A game in progress has no winner.

The point values live in `games.point_value`. They are set when a game is created or given its CFP slot, and later syncs do not change them. The tiebreak rules live in `lib/scoring.ts`.

## Local setup

You need Node 26, Docker and a College Football Data API key.

1. `nvm use` (reads `.nvmrc`).
2. `npm install`
3. `cp .env.example .env.local`, then fill in the values below. Local development uses the Clerk development keys; that is what makes `+clerk_test` addresses and the code `424242` work (see Developer testing).
4. `npm run db:run` starts Postgres in Docker on port 5433 (`scripts/docker-db.sh`). Use this connection string for `POSTGRES_URL`: `postgres://admin:password@localhost:5433/verceldb`.
5. `npm run db:migrate`
6. `npm run dev`, then open http://localhost:3000.

Tailwind 4 needs Safari 16.4 or newer, or a recent Chrome or Firefox.

### Environment variables

Names only. Never commit values. `.env.example` lists the same names.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_URL` | Postgres connection string. Every environment uses the `pg` driver (`db/db.ts`), and `drizzle.config.ts` reads it for migrations. |
| `CFBD_API_KEY` | College Football Data API key. Required. Read on the server only (`lib/server/cfbd.ts`). |
| `CFBD_API_URL` | College Football Data API base URL. Optional. Defaults to `https://api.collegefootballdata.com`. |
| `AUTO_SYNC` | Optional. `1` turns on sync-on-visit outside production, `0` turns it off everywhere. |
| `LIVE_SYNC_MINUTES` | Optional, default 10, minimum 2. Minutes between syncs while a game is live. |
| `CFBD_MONTHLY_CALLS` | Optional, default 1000: your CFBD plan's monthly calls. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key. The build fails without it. |
| `CLERK_SECRET_KEY` | Clerk secret key. Server only. |
| `ADMIN_EMAILS` | Comma-separated emails of pool admins (`lib/server/viewer.ts`). |
| `VIEWER_EMAILS` | Comma-separated emails that get "Uncle Paul mode": the admin page with every write control hidden and every write route refused. Needs a verified email, like admin. Checked on each request, never stored; removing an address removes access at once. |
| `HIDDEN_PLAYER_VIEWERS` | Optional. Comma-separated emails of people who can see hidden players (see Hidden players). Unlike admin, the stored email does not need to be verified, and being an admin grants nothing here. Checked on each request, never stored; removing an address removes access at once. |
| `EMAIL_PROVIDER` | Optional, default `log`: receipts are printed to the server log and not sent. `resend` sends them; set it in Production only. |
| `RESEND_API_KEY` | Resend API key (sending access for georgesfootballpool.com). Server only. Without it, `resend` falls back to `log`. |
| `EMAIL_FROM` | Optional, default `George's Football Pool <picks@georgesfootballpool.com>`. |
| `EMAIL_REPLY_TO` | Optional: where replies to a receipt go. |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Sign-in page. `/sign-in`. |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | Where sign-in goes when there is no return page. `/continue`. |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | Where sign-up goes when there is no return page. `/continue`. |
| `CLERK_AUTHORIZED_PARTIES` | Optional. Comma-separated origins Clerk accepts (`proxy.ts`). A wrong value signs everyone out. |

## Sign-in and who can do what

Results are public. Anyone can view every results page without signing in (`/welcome` and `/admin` need sign-in). Sign in to take part.

- Sign in with email and password (Clerk emails a code to confirm the address) or with Google.
- While your account has no player, a banner on every page says "Choose your player to join the pool". It links to `/welcome`. There you pick your player from the list, or add a new name with "I'm new". Each player can be claimed by one account.
- Each player's primary email is saved when they choose their player, verified or not (`users.email_verified` records which), so receipts reach everyone. Admins come from `ADMIN_EMAILS`, and only a verified address counts. An address added to the list promotes that player on the next request. Removing an address does not demote.
- `/admin` is for admins. Other people see an Admin-only screen, and signed-out visitors are sent to sign in.
- In `/admin`, **Backfill emails and send receipts** (shown when a signed-up player has no email) looks each such player up in Clerk, saves their primary email, and emails their picks receipt for the current season if they submitted. It never overwrites an existing email and is safe to run again.
- In `/admin`, Players lists who has signed up. Unlink fixes a wrong claim: the player goes back on the list and can be claimed again.

### Clerk setup (reference)

Clerk settings: email and password on, Google on, email link off. A development instance and a production instance each have their own keys.

- Vercel Production uses the live Clerk keys. Vercel Preview uses the development keys. Production is georgesfootballpool.com.
- Each Preview deployment has its own Neon database branch.
- Google on a production instance needs its own Google OAuth client. Development instances use Clerk's.

### Developer testing

- On the development instance, sign up with `+clerk_test` addresses (for example `name+clerk_test@example.com`). The email code is always `424242`.
- Passwords must be at least 10 characters.
- Clerk's bot check may block automated browsers.

### Adding an API route

Wrap every exported handler in a guard from `lib/server/viewer.ts`: `withPublic` (no check, a marker), `withSession`, `withUser` (a player) or `withAdmin`. Then add the route and method to the table in `tests/route-access.test.ts`. The test fails if a handler is unwrapped or missing from the table.

Guarded routes answer 401 `signed_out`, 403 `no_player` or `not_admin`, and 503 `auth_unavailable` when Clerk or the database fails during the check.

### Rollout

1. In Vercel, check Production has the live Clerk keys and Preview has the development keys. Check both also have `ADMIN_EMAILS` and the three `NEXT_PUBLIC_CLERK_*` URL variables.
2. Deploy.
3. Sign up, then choose your player. `/admin` opens if your address is in `ADMIN_EMAILS`.
4. After the deploy works, delete `AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` and any `NEXTAUTH_*` or `NEXT_PUBLIC_VERCEL_*` variables from Vercel. Delete the old GitHub OAuth app.

## Hidden players

A player can be hidden: a secret entry (for example an AI player) that only a chosen list of people can see. A hidden player is scored like everyone else, but the server leaves it out of every response for anyone not on the list: standings, trends, picks and pick counts, player lists and selectors, compare, the bracket, What if, the live scores strip, `/welcome`, and the admin pages, exports and reports. Signed-out visitors and admins who are not on the list never see it.

- Mark a player hidden in the database: `update users set is_hidden = true where name = '...';` (and `false` to show them again). The column is `users.is_hidden`, added by the `0015_hidden-players` migration.
- Set `HIDDEN_PLAYER_VIEWERS` to the emails that may see hidden players. Like `VIEWER_EMAILS`, case and spaces are ignored and it is checked on every request, but the address stored on the player does not need to be verified.
- People on the list see the hidden player everywhere, with a small "Hidden" badge by the name (or "(hidden)" in menus).
- Hidden players never change what anyone else sees. The tiebreaker's "closest to the real total" is decided among visible players only; a hidden player is scored against that baseline (full points if it is as close as the closest visible guess or closer), so visible players' points are the same for everyone. Ranks, pick counts and percentages for people not on the list leave the hidden player out entirely.
- A hidden player is never offered on `/welcome` and cannot be claimed, receives no email receipts and is skipped by the email backfill. Its name still counts as taken, because names are unique.
- Code: filter queries with `visibleUsers` / `visibleUserId` (`db/utils/visibility.ts`) and ask `canViewHiddenPlayers()` (`lib/server/viewer.ts`) for the flag. `tests/hidden-players.test.ts` fails when a module that reads players or picks does neither.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server. |
| `npm run build` | Build for production. |
| `npm test` | Run the tests in `tests/*.test.ts` with Node's test runner. |
| `npm run typecheck` | Type-check with `tsc --noEmit`. |
| `npm run db:check-brackets` | Read-only check that every stored playoff pick fits the player's own bracket and names the right loser. Prints `OK` per season or the problems. |
| `npm run db:generate` | Generate a migration from schema changes (`drizzle-kit generate`). |
| `npm run db:migrate` | Apply pending migrations in one transaction (`db/migrate.ts`, drizzle-orm's migrator). Unlike `drizzle-kit migrate` it prints the database error on failure, such as a migration's "migration stopped: …" check, and exits 1. |

On deploy, Vercel runs the build and then `db:migrate` (`vercel.json`); a failed migration fails the deploy and its reason is in the build log.

## New season

1. Edit `config/seasons/<year>.ts` (teams and bracket; the 2026 file says how to fill it in) and register it in `config/seasons/index.ts`.
2. `npm test` checks the config.
3. Deploy.
4. In `/admin`, run Update Teams, then Ingest Games. Ingest Games creates the bowls and the 11 CFP placeholder games. Run it again as bowls are announced.
5. Results and the later CFP rounds fill in on their own while the season is open (see Live scores). Update Games forces a refresh.

A season with no config, or no bracket yet, still loads its pages. Syncing and uploading say what to add.

## Picks

Everyone's picks are hidden until the first game of the season kicks off (a bowl or a playoff game, whichever is first), then shown to all, admins included. The server enforces this in every route that returns picks, and the pages show a countdown to the lock. Scenario standings (`POST /api/standings`) open at the same time. A pick made at that instant counts as locked.

### Picking on the site

Players pick on `/picks`: one tap per game, saved as they go, with progress and a countdown. The playoff fills forward: a tapped team appears in its next-round game. Changing an earlier pick removes the later picks that no longer fit and says which. The tiebreaker comes last. Everything locks when the season's first game kicks off (the server refuses later saves). A pick made on the site is never replaced by a CSV upload; CSV stays on `/admin` for bulk entry.

After signing in or choosing a player, someone with no picks in an open season goes straight to `/picks` (through `/continue`); everyone else goes back where they were.

### Email receipts

When a player submits their picks on the site, they get one email with the whole sheet (bowls, playoff bracket, champion, tiebreaker), built from what is saved (`db/utils/pick-receipt.ts`, `lib/email/receipt.ts`). It is sent after the response, so a failed email never affects the submit; `pick_submissions.receipt_sent_at` records a delivered receipt. CSV sheets get no automatic receipt. On `/admin`, **Email receipt** sends a submitted player's receipt again for the current season. Sending goes through Resend from the verified domain georgesfootballpool.com (free tier: 100 emails a day).

## Bracket

`/bracket` shows the playoff with real results and, if you choose a player, their picks laid over it: right and wrong marks, a team they picked that never reached the game, and where the pick no longer fits. Before the lock you can see only your own picks. Phones show one round at a time with round buttons; wide screens show the whole tree.

## Live scores

A strip under the header shows live and just-finished games (and games starting within the hour) with scores, how many people picked each side, and an If games ended now list of where everyone would rank. It shows only for the current season and polls while a game is live.

- What triggers an update: a visit to any page of the open season. The strip asks `/api/scoreboard`, and that request runs the update when it is due: at most every `LIVE_SYNC_MINUTES` while a game is live, and every 12 hours otherwise. Only that route starts an update, so the strip must stay mounted in the dashboard layout.
- Closed seasons (`closed: true` in the season config) are never touched.
- Budget: auto-update stops at 80% of `CFBD_MONTHLY_CALLS`. The admin buttons still work.
- `/admin` shows a status line under Update Games: the last run and calls used this month, the last failure, or that auto-update is off.
- Kill switch: set `AUTO_SYNC=0` and redeploy.

## Admin workflow

Open `/admin` and pick the season. Then:

1. Update Teams.
2. Ingest Games.
3. Choose the picks CSV and click Ingest Picks.
4. Scores update by themselves while the season is open. Click Update Games only to force a refresh, or to update a closed season.

Picks CSV:

- Columns: `Name`, one column per bowl game named `A vs B` (team names as in the teams table), `CFP Game 1` to `CFP Game 11` (the slot numbers in the season config; all 11 or none), and `Score` (the championship total).
- Uploading adds and changes picks. It never removes any. A blank cell keeps what is stored, and so does a player or game missing from the file.
- A pick or score entered on the site is never replaced. The report lists any that differ from the file under "Check these".
- A name that appears twice uses its last row. A bad row skips that player only.
- Uploading also scores the picks.

Players:

- Names ignore case and outer spaces, so `Curtis` and `Curtis ` are one player.
- Someone who signed up as new but already has picks under another player is fixed in `/admin`, Players, Merge into... on the new player. The dialog shows what moves: picks and the championship score go to the player you keep. A pick on a game where the kept player already has one is not used; the kept player's pick stays. The sign-in moves too, but two players with different accounts cannot be merged (unlink one first). The merged player is removed, and this cannot be undone there. The `player_merges` table keeps a record of every row a merge dropped.

## Year

The year chosen in the top bar sticks across pages. It is kept in the browser tab's session storage and carried in links as `?year=`. A year in the link wins. A year outside 2024 to the current year is ignored.

## Test season (local only)

`npm run db:seed-mock` fills your local database with a made-up season, "Test season" (`?year=2099`): a bowl list, a full 12-team bracket with placeholder later rounds, and games that are upcoming, in progress and final. `npm run db:reset-mock` removes it and nothing else.

- Default: some games are final, one bowl and one playoff game are live, the rest are upcoming, and picks are locked. `npm run db:seed-mock -- --open` instead makes every game upcoming, so you can test picking.
- Six players: Mock No Picks (no picks), Mock Some Picks (the bowls only), and Mock All Picks, Mock Favorite, Mock Underdog and Mock Coinflip (every game plus a score guess).
- Choose a mock player on `/welcome`. Players, then Unlink frees you to choose another.
- A re-seed resets the season's picks (including any made on the site) and moves kickoff times to "now", but keeps who has claimed which mock player.
- `POOL_CURRENT_SEASON=2099` (or `2025`) in `.env.local` makes that season the current one for local testing. It is ignored unless `POSTGRES_URL` is local and the value is a valid season.
- The Test season and `POOL_CURRENT_SEASON` work only under `npm run dev`; the local-database check refuses `NODE_ENV=production`, so `npm run build` and `npm start` do not show them.
- The scripts refuse any `POSTGRES_URL` that is not on this computer, and the Test season shows in the year selector only when the app runs against a local database.
