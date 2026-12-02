import { NextRequest } from "next/server";

import { loadSeasonScoringData } from "@/db/utils/load-season";
import { computeStandings } from "@/lib/scoring";
import { getBowlYear } from "@/lib/utils";

export const dynamic = "force-dynamic";

const invalidYear = () => Response.json({ error: "Invalid year parameter" }, { status: 400 });

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const yearParam = searchParams.get("year");
  const season = yearParam ? parseInt(yearParam, 10) : getBowlYear();
  if (isNaN(season)) return invalidYear();

  try {
    const data = await loadSeasonScoringData(season);
    const numGames = Number(searchParams.get("numGames"));
    return Response.json({ standings: computeStandings(data, { numGames }) });
  } catch (error) {
    console.error("Error calculating standings:", error);
    return Response.json({ error: "Failed to calculate standings" }, { status: 500 });
  }
}

// Type for the predictions payload
type PredictionsPayload = {
  predictions: Record<string, string>; // gameId -> predictedTeamId
  totalScorePrediction?: number;
  year?: number | string;
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as PredictionsPayload;
    const season = body.year ? Number(body.year) : getBowlYear();
    if (isNaN(season)) return invalidYear();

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
}
