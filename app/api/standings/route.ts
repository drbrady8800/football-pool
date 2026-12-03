import { NextRequest } from "next/server";

import { loadSeasonScoringData } from "@/db/utils/load-season";
import { hideUntilLock, isLocked } from "@/lib/pick-lock";
import { computeStandings } from "@/lib/scoring";
import { withPublic } from "@/lib/server/viewer";
import { getBowlYear } from "@/lib/utils";

export const dynamic = "force-dynamic";

const invalidYear = () => Response.json({ error: "Invalid year parameter" }, { status: 400 });

export const GET = withPublic(async (request: NextRequest) => {
  const { searchParams } = request.nextUrl;
  const yearParam = searchParams.get("year");
  const season = yearParam ? parseInt(yearParam, 10) : getBowlYear();
  if (isNaN(season)) return invalidYear();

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
    const season = body.year ? Number(body.year) : getBowlYear();
    if (isNaN(season)) return invalidYear();

    // Guesses stay hidden before the lock, as in GET.
    const { data } = hideUntilLock(await loadSeasonScoringData(season), new Date());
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
