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

The rules live in `lib/scoring.ts`.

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
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key. The build fails without it. |
| `CLERK_SECRET_KEY` | Clerk secret key. Server only. |
| `ADMIN_EMAILS` | Comma-separated emails of pool admins (`lib/server/viewer.ts`). |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Sign-in page. `/sign-in`. |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | Where sign-in goes when there is no return page. `/`. |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | Where sign-up goes when there is no return page. `/`. |
| `CLERK_AUTHORIZED_PARTIES` | Optional. Comma-separated origins Clerk accepts (`proxy.ts`). A wrong value signs everyone out. |

## Sign-in and who can do what

Results are public. Anyone can view every results page without signing in (`/welcome` and `/admin` need sign-in). Sign in to take part.

- Sign in with email and password (Clerk emails a code to confirm the address) or with Google.
- While your account has no player, a banner on every page says "Choose your player to join the pool". It links to `/welcome`. There you pick your player from the list, or add a new name with "I'm new". Each player can be claimed by one account.
- Admins come from `ADMIN_EMAILS`. Only a verified email address counts. An address added to the list promotes that player on the next request. Removing an address does not demote.
- `/admin` is for admins. Other people see an Admin-only screen, and signed-out visitors are sent to sign in.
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

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server. |
| `npm run build` | Build for production. |
| `npm test` | Run the tests in `tests/*.test.ts` with Node's test runner. |
| `npm run typecheck` | Type-check with `tsc --noEmit`. |
| `npm run db:generate` | Generate a migration from schema changes (`drizzle-kit generate`). |
| `npm run db:migrate` | Apply pending migrations in one transaction (`db/migrate.ts`, drizzle-orm's migrator). Unlike `drizzle-kit migrate` it prints the database error on failure, such as a migration's "migration stopped: …" check, and exits 1. |

On deploy, Vercel runs the build and then `db:migrate` (`vercel.json`); a failed migration fails the deploy and its reason is in the build log.

## New season

Until this is automated, do it by hand:

1. In `db/consts.ts`, add the year to `teamsByYear`, `firstRoundByeTeamsByYear` and `cfpStructureByYear`.
2. Deploy.
3. In `/admin`, run Ingest Teams, then Ingest Games.

## Admin workflow

Open `/admin` and pick the season. Then:

1. Ingest Teams.
2. Ingest Games.
3. Choose the picks CSV and click Ingest Picks.
4. After games finish, click Update Games to pull in results.

Warnings:

- Uploading a picks CSV **replaces** all picks and score predictions for that season.
- After a CSV upload, click Update Games to score. Scores are not updated until you do.
