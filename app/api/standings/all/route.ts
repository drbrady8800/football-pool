import { alias } from 'drizzle-orm/pg-core';
import { eq, sql } from "drizzle-orm";

import db from "@/db/db";
import games from "@/db/schema/games";
import teams from "@/db/schema/teams";
import { loadSeasonScoringData } from "@/db/utils/load-season";
import { computeTimeline, TIEBREAK_ROW_ID } from "@/lib/scoring";
import { parseSeasonParam } from "@/lib/server/season-param";
import { type StandingChartRow } from "@/lib/types";
import { canViewHiddenPlayers, withPublic } from "@/lib/server/viewer";

export const dynamic = 'force-dynamic';

export const GET = withPublic(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const parsed = parseSeasonParam(searchParams.get('year'));
  if (!parsed.ok) return parsed.response;
  const season = parsed.season;

  try {
    const homeTeam = alias(teams, 'homeTeam');
    const awayTeam = alias(teams, 'awayTeam');

    const [timeline, labels] = await Promise.all([
      canViewHiddenPlayers().then((canSeeHidden) => loadSeasonScoringData(season, canSeeHidden)).then(computeTimeline),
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
    return Response.json({ error: "Couldn't load the trend. Reload the page to try again." }, { status: 500 });
  }
});
