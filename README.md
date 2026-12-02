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
3. `cp .env.example .env.local`, then fill in the values below.
4. `npm run db:run` starts Postgres in Docker on port 5433 (`scripts/docker-db.sh`). Use this connection string for `POSTGRES_URL`: `postgres://admin:password@localhost:5433/verceldb`.
5. `npm run db:migrate`
6. `npm run dev`, then open http://localhost:3000.

Tailwind 4 needs Safari 16.4 or newer, or a recent Chrome or Firefox.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `POSTGRES_URL` | Postgres connection string. Every environment uses the `pg` driver (`db/db.ts`), and `drizzle.config.ts` reads it for migrations. |
| `NEXTAUTH_URL` | Base URL of the app for sign-in. `http://localhost:3000` locally. |
| `AUTH_SECRET` | Secret used to sign sessions. Generate a random 32-byte value. |
| `AUTH_GITHUB_ID` | GitHub OAuth app client ID. |
| `AUTH_GITHUB_SECRET` | GitHub OAuth app client secret. |
| `CFBD_API_KEY` | College Football Data API key. Required. Read on the server only (`lib/server/cfbd.ts`). |
| `CFBD_API_URL` | College Football Data API base URL. Optional. Defaults to `https://api.collegefootballdata.com`. |
| `NEXT_PUBLIC_VERCEL_ENV` | Set to `development` to allow `http://localhost:3000` and `http://localhost:3001` as origins in `proxy.ts`. Any other value allows only the deployed Vercel URLs. |

Sign-in uses NextAuth with GitHub (`lib/auth.ts`). That file passes `GITHUB_ID` and `GITHUB_SECRET` to the provider. If they are unset, NextAuth falls back to `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET`, so the names in `.env.example` work. Phase 1 replaces NextAuth with Clerk.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server. |
| `npm run build` | Build for production. |
| `npm test` | Run the tests in `tests/*.test.ts` with Node's test runner. |
| `npm run typecheck` | Type-check with `tsc --noEmit`. |
| `npm run db:generate` | Generate a migration from schema changes (`drizzle-kit generate`). |
| `npm run db:migrate` | Apply migrations (`drizzle-kit migrate`). |

On deploy, Vercel runs the build and then `db:migrate` (`vercel.json`).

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
- `/admin` and the API routes that write data are **unprotected** until Phase 1 adds sign-in checks. Do not share the deployed URL with people you do not trust.
