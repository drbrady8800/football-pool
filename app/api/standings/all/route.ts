import { alias } from 'drizzle-orm/pg-core';
import { eq, sql } from "drizzle-orm";

import db from "@/db/db";
import games from "@/db/schema/games";
import teams from "@/db/schema/teams";
import { loadSeasonScoringData } from "@/db/utils/load-season";
import { computeTimeline, TIEBREAK_ROW_ID } from "@/lib/scoring";
import { getBowlYear } from "@/lib/utils";
import { type StandingChartRow } from "@/lib/types";
import { withPublic } from "@/lib/server/viewer";

export const dynamic = 'force-dynamic';

export const GET = withPublic(async (request: Request) => {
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
    const homeTeam = alias(teams, 'homeTeam');
    const awayTeam = alias(teams, 'awayTeam');

    const [timeline, labels] = await Promise.all([
      loadSeasonScoringData(season).then(computeTimeline),
      db
        .select({
          gameId: games.id,
          label: sql<string>`coalesce(${homeTeam.abbreviation}, 'TBD') || ' vs ' || coalesce(${awayTeam.abbreviation}, 'TBD')`
        })
        .from(games)
        .leftJoin(homeTeam, eq(games.homeTeamId, homeTeam.id))
        .leftJoin(awayTeam, eq(games.awayTeamId, awayTeam.id))
        .where(eq(games.season, season))
    ]);
    const labelById = new Map(labels.map((l) => [l.gameId, l.label]));
    const data: StandingChartRow[] = timeline.map((row) => ({
      ...row,
      game: row.gameId === TIEBREAK_ROW_ID ? 'Tie Breaker' : (labelById.get(row.gameId) ?? 'TBD vs TBD')
    }));

    return Response.json(data);

  } catch (error) {
    console.error('Error calculating standings over time:', error);
    return Response.json({ error: 'Failed to calculate standings over time' }, { status: 500 });
  }
});
