import { eq } from "drizzle-orm";

import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import scorePredictions from "@/db/schema/scorePredictions";
import users from "@/db/schema/users";
import { type SeasonScoringData } from "@/lib/scoring";

export async function loadSeasonScoringData(season: number): Promise<SeasonScoringData> {
  const [userRows, gameRows, pickRows, scorePredictionRows] = await Promise.all([
    db.select({ id: users.id, name: users.name }).from(users),
    db
      .select({
        id: games.id,
        name: games.name,
        gameDate: games.gameDate,
        isComplete: games.isComplete,
        homeTeamId: games.homeTeamId,
        awayTeamId: games.awayTeamId,
        winningTeamId: games.winningTeamId,
        homeTeamScore: games.homeTeamScore,
        awayTeamScore: games.awayTeamScore,
        cfpSlot: games.cfpSlot,
        pointValue: games.pointValue
      })
      .from(games)
      .where(eq(games.season, season)),
    db
      .select({
        userId: picks.userId,
        gameId: picks.gameId,
        winningTeamId: picks.winningTeamId,
        pointsEarned: picks.pointsEarned
      })
      .from(picks)
      .innerJoin(games, eq(picks.gameId, games.id))
      .where(eq(games.season, season)),
    db
      .select({ userId: scorePredictions.userId, score: scorePredictions.score })
      .from(scorePredictions)
      .where(eq(scorePredictions.season, season))
  ]);

  return { users: userRows, games: gameRows, picks: pickRows, scorePredictions: scorePredictionRows };
}
