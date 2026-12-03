// Server only (root layout, API routes, /continue). Which seasons exist beyond the real
// ones, and which one is "current", with a local-testing override.
import { checkLocalDatabaseUrl } from "@/lib/local-database";
import { MOCK_SEASONS } from "@/config/seasons/mock";
import { parseYear } from "@/lib/year";
import { getBowlYear } from "@/lib/utils";

type Env = Record<string, string | undefined>;

// The mock seasons only against a local database; never on a deployment.
export function extraSeasons(env: Env = process.env): number[] {
  return checkLocalDatabaseUrl(env.POSTGRES_URL, env).ok ? [...MOCK_SEASONS] : [];
}

// getBowlYear(), or POOL_CURRENT_SEASON when the database is local and the value is a valid season.
export function currentSeason(env: Env = process.env): number {
  const real = getBowlYear();
  return parseYear(env.POOL_CURRENT_SEASON, real, extraSeasons(env)) ?? real;
}
