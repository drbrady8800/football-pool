// Server only. The one place an API route turns ?year= (or a body year) into a season.
import { parseYear } from "@/lib/year";
import { getBowlYear } from "@/lib/utils";
import { currentSeason, extraSeasons } from "@/lib/server/current-season";

export type SeasonParam = { ok: true; season: number } | { ok: false; response: Response };

export const UNKNOWN_SEASON_MESSAGE = "Unknown season. Pick a season from the list.";

// Empty or missing means the current season. Anything else must be a real season
// (2024 up to the real bowl year) or an extra season (local Test season); never throws.
export function parseSeasonParam(
  raw: string | null | undefined,
  currentYear?: number,
  extra?: readonly number[]
): SeasonParam {
  if (raw === null || raw === undefined || raw === "") {
    return { ok: true, season: currentYear ?? currentSeason() };
  }
  const real = getBowlYear();
  const season = parseYear(raw, currentYear ?? real, extra ?? extraSeasons(), Math.min(currentYear ?? real, real));
  if (season === null) {
    return { ok: false, response: Response.json({ error: UNKNOWN_SEASON_MESSAGE }, { status: 400 }) };
  }
  return { ok: true, season };
}
