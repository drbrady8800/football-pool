import { NextRequest } from "next/server";

import { loadSeasonScoringData } from "@/db/utils/load-season";
import { isLocked } from "@/lib/pick-lock";
import { computeStandings } from "@/lib/scoring";
import { canViewHiddenPlayers, withPublic } from "@/lib/server/viewer";
import { parseSeasonParam } from "@/lib/server/season-param";

export const dynamic = "force-dynamic";

export const GET = withPublic(async (request: NextRequest) => {
  const { searchParams } = request.nextUrl;
  const parsed = parseSeasonParam(searchParams.get('year'));
  if (!parsed.ok) return parsed.response;
  const season = parsed.season;

  try {
    const data = await loadSeasonScoringData(season, await canViewHiddenPlayers());
    // Before the lock a tiebreaker guess is someone's pick: players are listed, guesses stay hidden.
    const visible = isLocked(data.games, new Date()) ? data : { ...data, scorePredictions: [] };
    const numGames = Number(searchParams.get("numGames"));
    return Response.json({ standings: computeStandings(visible, { numGames }) });
  } catch (error) {
    console.error("Error calculating standings:", error);
    return Response.json({ error: "Couldn't load the standings. Reload the page to try again." }, { status: 500 });
  }
});
