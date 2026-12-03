import { NextRequest } from "next/server";

import { loadSeasonScoringData } from "@/db/utils/load-season";
import { loadPicksWindow } from "@/db/utils/pick-lock";
import { isLocked } from "@/lib/pick-lock";
import { computeStandings } from "@/lib/scoring";
import { withPublic } from "@/lib/server/viewer";
import { parseSeasonParam } from "@/lib/server/season-param";

export const dynamic = "force-dynamic";

export const GET = withPublic(async (request: NextRequest) => {
  const { searchParams } = request.nextUrl;
  const parsed = parseSeasonParam(searchParams.get('year'));
  if (!parsed.ok) return parsed.response;
  const season = parsed.season;

  try {
    const data = await loadSeasonScoringData(season);
    // Before the lock a tiebreaker guess is someone's pick: players are listed, guesses stay hidden.
    const visible = isLocked(data.games, new Date()) ? data : { ...data, scorePredictions: [] };
    const numGames = Number(searchParams.get("numGames"));
    return Response.json({ standings: computeStandings(visible, { numGames }) });
  } catch (error) {
    console.error("Error calculating standings:", error);
    return Response.json({ error: "Failed to calculate standings" }, { status: 500 });
  }
});

// Type for the predictions payload
type PredictionsPayload = {
  predictions: Record<string, string>; // gameId -> predictedTeamId
  totalScorePrediction?: number;
  year?: number | string;
};

export const POST = withPublic(async (request: NextRequest) => {
  try {
    const body = (await request.json()) as PredictionsPayload;
    const parsed = parseSeasonParam(body.year == null ? null : String(body.year));
    if (!parsed.ok) return parsed.response;
    const season = parsed.season;

    // Scenarios reveal picks through point changes, so they open when picks lock.
    if ((await loadPicksWindow(season)).state === "open") {
      return Response.json({ error: "Scenarios open when picks lock.", code: "picks_hidden" }, { status: 409 });
    }
    const data = await loadSeasonScoringData(season);
    const standings = computeStandings(data, {
      hypothetical: { winners: body.predictions, totalScore: body.totalScorePrediction }
    });
    return Response.json({ standings });
  } catch (error) {
    console.error("Error calculating hypothetical standings:", error);
    return Response.json(
      { error: "Failed to calculate hypothetical standings" },
      { status: 500 }
    );
  }
});
