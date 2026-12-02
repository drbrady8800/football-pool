import { and, eq, sql } from "drizzle-orm";
import { alias } from 'drizzle-orm/pg-core';

import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import users from "@/db/schema/users";
import teams from "@/db/schema/teams";
import { loadSeasonScoringData } from "@/db/utils/load-season";
import { getChampionshipTotal, getTiebreakResults } from "@/lib/scoring";
import { getBowlYear } from "@/lib/utils";
import { type StandingChartColumn } from "@/lib/types";

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const yearParam = searchParams.get('year');
  const season = yearParam ? parseInt(yearParam, 10) : getBowlYear();
  
  if (isNaN(season)) {
    return Response.json(
      { error: 'Invalid year parameter' },
      { status: 400 }
    );
  }

  try {
    // Alias tables for home and away teams
    const homeTeam = alias(teams, 'homeTeam');
    const awayTeam = alias(teams, 'awayTeam');

    // Get cumulative points for each user after each game
    const results = await db
      .select({
        gameId: games.id,
        gameName: sql<string>`${homeTeam.abbreviation} || ' vs ' || ${awayTeam.abbreviation}`,
        isChampionship: sql<boolean>`games.name ILIKE '%National Championship%'`,
        gameDate: games.gameDate,
        userId: users.id,
        name: users.name,
        cumulativePoints: sql<number>`
          sum(${picks.pointsEarned})
          over (
            partition by ${users.id} 
            order by ${games.gameDate} 
            rows between unbounded preceding and current row
          )
        `,
      })
      .from(users)
      .leftJoin(picks, eq(picks.userId, users.id))
      .leftJoin(games, eq(picks.gameId, games.id))
      .leftJoin(homeTeam, eq(games.homeTeamId, homeTeam.id))
      .leftJoin(awayTeam, eq(games.awayTeamId, awayTeam.id))
      .where(
        and(
          eq(games.season, season),
          eq(games.isComplete, true)
        )
      )
      .orderBy(games.gameDate, users.id);

    // Transform the data into the desired format
    const gameStandings: StandingChartColumn[] = [];
    let currentGame: string | null = null;
    let currentStanding: StandingChartColumn | null = null;

    results.forEach((row) => {
      if (currentGame !== row.gameName) {
        if (currentStanding) {
          gameStandings.push(currentStanding);
        }
        currentGame = row.gameName;
        currentStanding = {
          game: row.gameName,
        };
      }
    
      if (currentStanding) {
        currentStanding[row.userId] = row.cumulativePoints;
      }
    });
    
    // Always push the last standing after the loop
    if (currentStanding) {
      gameStandings.push(currentStanding);
    }
    
    // Then handle prediction points
    const data = await loadSeasonScoringData(season);
    const championshipTotal = getChampionshipTotal(data.games);
    const lastStanding = gameStandings.at(-1);
    if (championshipTotal !== null && lastStanding) {
      const tiebreak = getTiebreakResults(data.scorePredictions, championshipTotal);
      const scoreStanding: StandingChartColumn = {
        game: 'Tie Breaker',
      };
      for (const userId in tiebreak) {
        if (!(userId in lastStanding)) continue;
        scoreStanding[userId] = Number(lastStanding[userId]) + tiebreak[userId].points;
      }
      if (Object.keys(tiebreak).length > 0) {
        gameStandings.push(scoreStanding);
      }
    }

    return Response.json(gameStandings);

  } catch (error) {
    console.error('Error calculating standings over time:', error);
    return Response.json({ error: 'Failed to calculate standings over time' }, { status: 500 });
  }
}
