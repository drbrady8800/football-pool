import { eq } from 'drizzle-orm';

import db from '@/db/db';
import games from '@/db/schema/games';
import teams from '@/db/schema/teams';
import { scoreSeasonPicks } from '@/db/utils/score-season-picks';
import { requireSeasonConfig } from '@/config/seasons';
import type { GameSyncReport } from '@/lib/admin-report';
import { planGameSync } from '@/lib/game-sync';
import { fetchPostseasonGames } from '@/lib/server/cfbd';

// Fetches CFBD first, then plans, writes and rescores in one transaction, so a
// winner never lands without its picks' points.
async function syncGames(year: number, insert: boolean): Promise<GameSyncReport> {
  const config = requireSeasonConfig(year);
  const apiGames = await fetchPostseasonGames(year);

  return db.transaction(async (tx) => {
    const teamRows = await tx.select({ id: teams.id, name: teams.name }).from(teams);
    const dbGames = await tx
      .select({
        id: games.id,
        season: games.season,
        name: games.name,
        gameDate: games.gameDate,
        homeTeamId: games.homeTeamId,
        awayTeamId: games.awayTeamId,
        winningTeamId: games.winningTeamId,
        homeTeamScore: games.homeTeamScore,
        awayTeamScore: games.awayTeamScore,
        isComplete: games.isComplete,
        cfpSlot: games.cfpSlot,
        pointValue: games.pointValue
      })
      .from(games)
      .where(eq(games.season, year));

    const plan = planGameSync({
      config,
      teamIds: new Map(teamRows.map((t) => [t.name, t.id])),
      dbGames,
      apiGames,
      insert
    });

    for (const { id, set } of plan.updates) {
      await tx.update(games).set(set).where(eq(games.id, id));
    }
    if (plan.inserts.length > 0) {
      await tx.insert(games).values(plan.inserts);
    }
    await scoreSeasonPicks(tx, year, { onlyUnscored: config.closed });

    const inserted = plan.inserts.length;
    const updated = plan.updates.length;
    return {
      message: `${inserted} games added, ${updated} updated, ${plan.unchanged} unchanged`,
      warnings: plan.warnings,
      inserted,
      updated,
      unchanged: plan.unchanged
    };
  });
}

export function ingestGames({ year }: { year: number }): Promise<GameSyncReport> {
  return syncGames(year, true);
}

export function updateGames({ year }: { year: number }): Promise<GameSyncReport> {
  return syncGames(year, false);
}
