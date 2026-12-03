import { and, eq, ne, or, sql } from "drizzle-orm";
import { parse } from "csv-parse/sync";

import { requireSeasonConfig } from "@/config/seasons";
import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import scorePredictions from "@/db/schema/scorePredictions";
import teams from "@/db/schema/teams";
import users from "@/db/schema/users";
import { scoreSeasonPicks } from "@/db/utils/score-season-picks";
import type { PicksImportReport } from "@/lib/admin-report";
import { normalizePlayerName } from "@/lib/players";
import { planPicksImport, PicksImportError } from "@/lib/picks-import";

function readCsv(csvContent: string): { columns: string[]; rows: Record<string, string>[] } {
  let columns: string[] = [];
  try {
    const rows: Record<string, string>[] = parse(csvContent, {
      bom: true,
      skip_empty_lines: true,
      // csv-parse keeps only the last of a repeated header, so keep the list for the planner
      columns: (header: string[]) => (columns = header.map((h) => h.trim()))
    });
    return { columns, rows };
  } catch (error) {
    throw new PicksImportError(`The file could not be read as CSV: ${error instanceof Error ? error.message : "unknown error"}`);
  }
}

const CHUNK = 500;

// A site pick or score is never changed here, and nothing is deleted: the file
// adds picks and replaces stored csv picks. All or nothing.
export async function ingestPicks({ year, csvContent }: { year: number; csvContent: string }): Promise<PicksImportReport> {
  const config = requireSeasonConfig(year);
  if (config.closed) {
    throw new PicksImportError(`Season ${year} is closed. Check the year selector.`);
  }
  const { columns, rows } = readCsv(csvContent);

  return db.transaction(async (tx) => {
    const allTeams = await tx.select({ id: teams.id, name: teams.name }).from(teams);
    const allUsers = await tx.select({ id: users.id, name: users.name }).from(users);
    const seasonGames = await tx
      .select({ id: games.id, cfpSlot: games.cfpSlot, homeTeamId: games.homeTeamId, awayTeamId: games.awayTeamId })
      .from(games)
      .where(eq(games.season, year));
    const seasonPicks = await tx
      .select({ userId: picks.userId, gameId: picks.gameId, winningTeamId: picks.winningTeamId, source: picks.source })
      .from(picks)
      .where(eq(picks.season, year))
      .for("update");
    const seasonScores = await tx
      .select({ userId: scorePredictions.userId, score: scorePredictions.score, source: scorePredictions.source })
      .from(scorePredictions)
      .where(eq(scorePredictions.season, year))
      .for("update");

    const { players, report } = planPicksImport({
      season: year,
      bracket: config.bracket,
      columns,
      rows,
      teams: allTeams,
      users: allUsers,
      games: seasonGames,
      picks: seasonPicks,
      scores: seasonScores
    });

    const pickRows: (typeof picks.$inferInsert)[] = [];
    const scoreRows: (typeof scorePredictions.$inferInsert)[] = [];
    for (const player of players) {
      let userId = player.userId;
      if (!userId) {
        const [created] = await tx.insert(users).values({ name: normalizePlayerName(player.name) }).returning({ id: users.id });
        userId = created.id;
      }
      for (const pick of player.picks) {
        pickRows.push({ userId, gameId: pick.gameId, winningTeamId: pick.winningTeamId, losingTeamId: pick.losingTeamId, season: year, source: "csv" });
      }
      if (player.score !== null) scoreRows.push({ userId, season: year, score: player.score, source: "csv" });
    }

    for (let i = 0; i < pickRows.length; i += CHUNK) {
      await tx
        .insert(picks)
        .values(pickRows.slice(i, i + CHUNK))
        .onConflictDoUpdate({
          target: [picks.userId, picks.gameId],
          set: {
            winningTeamId: sql`excluded.winning_team_id`,
            losingTeamId: sql`excluded.losing_team_id`,
            pointsEarned: null,
            submittedAt: sql`now()`
          },
          setWhere: and(
            eq(picks.source, "csv"),
            or(ne(picks.winningTeamId, sql`excluded.winning_team_id`), ne(picks.losingTeamId, sql`excluded.losing_team_id`))
          )
        });
    }
    for (let i = 0; i < scoreRows.length; i += CHUNK) {
      await tx
        .insert(scorePredictions)
        .values(scoreRows.slice(i, i + CHUNK))
        .onConflictDoUpdate({
          target: [scorePredictions.userId, scorePredictions.season],
          set: { score: sql`excluded.score` },
          setWhere: and(eq(scorePredictions.source, "csv"), ne(scorePredictions.score, sql`excluded.score`))
        });
    }

    await scoreSeasonPicks(tx, year, { onlyUnscored: config.closed });
    return report;
  });
}
