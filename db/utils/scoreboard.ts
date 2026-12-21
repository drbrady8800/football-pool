import { and, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { unstable_cache } from "next/cache";

import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import teams from "@/db/schema/teams";
import { isSubmitted } from "@/db/utils/submissions";
import { visibleUserId } from "@/db/utils/visibility";
import { loadSeasonScoringData } from "@/db/utils/load-season";
import { seasonTag } from "@/db/utils/season-standings";
import { buildScoreboard, selectScoreboardGames, type GameWithTeams, type ScoreboardSnapshot } from "@/lib/scoreboard";

// gameId -> teamId -> picks, one GROUP BY.
export async function countPicksByGame(season: number, gameIds: string[], canSeeHidden: boolean): Promise<Record<string, Record<string, number>>> {
  if (gameIds.length === 0) return {};
  const rows = await db
    .select({ gameId: picks.gameId, teamId: picks.winningTeamId, n: sql<number>`count(*)::int` })
    .from(picks)
    .where(and(eq(picks.season, season), inArray(picks.gameId, gameIds), isSubmitted(picks.userId, picks.season), visibleUserId(picks.userId, canSeeHidden)))
    .groupBy(picks.gameId, picks.winningTeamId);
  const counts: Record<string, Record<string, number>> = {};
  for (const r of rows) (counts[r.gameId] ??= {})[r.teamId] = r.n;
  return counts;
}

async function loadGamesWithTeams(season: number): Promise<GameWithTeams[]> {
  const home = alias(teams, "home_team");
  const away = alias(teams, "away_team");
  const rows = await db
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
      pointValue: games.pointValue,
      homeTeam: { id: home.id, name: home.name, abbreviation: home.abbreviation, primaryColor: home.primaryColor, logoUrl: home.logoUrl },
      awayTeam: { id: away.id, name: away.name, abbreviation: away.abbreviation, primaryColor: away.primaryColor, logoUrl: away.logoUrl }
    })
    .from(games)
    .leftJoin(home, eq(games.homeTeamId, home.id))
    .leftJoin(away, eq(games.awayTeamId, away.id))
    .where(eq(games.season, season));
  // The select type already allows null for a missing team.
  return rows;
}

async function computeSnapshot(season: number, canSeeHidden: boolean): Promise<ScoreboardSnapshot> {
  const now = new Date();
  const [gameRows, scoring] = await Promise.all([loadGamesWithTeams(season), loadSeasonScoringData(season, canSeeHidden)]);
  // Pick counts only for shown games that have kicked off.
  const started = selectScoreboardGames(gameRows, now)
    .filter((g) => now.getTime() >= new Date(g.gameDate).getTime())
    .map((g) => g.id);
  const pickCounts = await countPicksByGame(season, started, canSeeHidden);
  return buildScoreboard({ season, now, games: gameRows, pickCounts, scoring });
}

// Tagged so a sync that changes scores expires it; 30s covers the rest.
// Keyed by who may see hidden players: pick counts and the "if games ended now" list differ between the two.
export function getScoreboardSnapshot(season: number, canSeeHidden: boolean): Promise<ScoreboardSnapshot> {
  return unstable_cache(() => computeSnapshot(season, canSeeHidden), ["scoreboard", String(season), canSeeHidden ? "with-hidden" : "public"], {
    tags: [seasonTag(season)],
    revalidate: 30
  })();
}
