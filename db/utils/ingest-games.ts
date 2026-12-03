import { eq } from 'drizzle-orm';

import db from '@/db/db';
import games from '@/db/schema/games';
import teams from '@/db/schema/teams';
import { scoreSeasonPicks } from '@/db/utils/score-season-picks';
import { requireSeasonConfig } from '@/config/seasons';
import type { GameSyncReport } from '@/lib/admin-report';
import { planGameSync } from '@/lib/game-sync';
import { planLiveStatus } from '@/lib/live';
import { fetchPostseasonGamesWithLimit } from '@/lib/server/cfbd';

export type GamesSyncRun = { report: GameSyncReport; callsRemaining: number | null; changed: number };

// Fetches CFBD first, then plans, writes and rescores in one transaction, so a
// winner never lands without its picks' points.
async function syncGames(year: number, insert: boolean, now: Date = new Date()): Promise<GamesSyncRun> {
  const config = requireSeasonConfig(year);
  const { games: apiGames, callsRemaining } = await fetchPostseasonGamesWithLimit(year);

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

    const liveRows = await tx
      .select({ id: games.id, gameDate: games.gameDate, isComplete: games.isComplete, liveStatus: games.liveStatus })
      .from(games)
      .where(eq(games.season, year));
    const liveUpdates = planLiveStatus(liveRows, now, config.closed);
    for (const { id, liveStatus } of liveUpdates) {
      await tx.update(games).set({ liveStatus }).where(eq(games.id, id));
    }
    await scoreSeasonPicks(tx, year, { onlyUnscored: config.closed });

    const inserted = plan.inserts.length;
    const updated = plan.updates.length;
    return {
      report: {
        message: `${inserted} games added, ${updated} updated, ${plan.unchanged} unchanged`,
        warnings: plan.warnings,
        inserted,
        updated,
        unchanged: plan.unchanged
      },
      callsRemaining,
      changed: inserted + updated + liveUpdates.length
    };
  });
}

export async function ingestGames({ year }: { year: number }): Promise<GameSyncReport> {
  return (await syncGames(year, true)).report;
}

export async function updateGames({ year }: { year: number }): Promise<GameSyncReport> {
  return (await syncGames(year, false)).report;
}

export function syncSeasonGames({ year, now }: { year: number; now?: Date }): Promise<GamesSyncRun> {
  return syncGames(year, false, now);
}
