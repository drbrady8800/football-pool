import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';

import type db from '@/db/db';
import games from '@/db/schema/games';
import picks from '@/db/schema/picks';

export type DbOrTx = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

// Scores every pick of the season whose game has a winner: the game's point
// value for the right team, 0 otherwise. One statement, run in the same
// transaction that wrote the winners. onlyUnscored (closed seasons) leaves
// every pick that already has points alone.
export async function scoreSeasonPicks(tx: DbOrTx, season: number, options: { onlyUnscored: boolean }): Promise<void> {
  const points = sql<number>`case when ${picks.winningTeamId} = ${games.winningTeamId} then ${games.pointValue} else 0 end`;
  await tx
    .update(picks)
    .set({ pointsEarned: points })
    .from(games)
    .where(and(
      eq(picks.gameId, games.id),
      eq(games.season, season),
      isNotNull(games.winningTeamId),
      options.onlyUnscored ? isNull(picks.pointsEarned) : sql`${picks.pointsEarned} is distinct from ${points}`
    ));
}
