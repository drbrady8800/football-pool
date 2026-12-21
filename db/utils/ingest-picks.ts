import { and, eq, ne, or, sql } from "drizzle-orm";
import { parse } from "csv-parse/sync";

import { requireSeasonConfig } from "@/config/seasons";
import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import pickSubmissions from "@/db/schema/pickSubmissions";
import scorePredictions from "@/db/schema/scorePredictions";
import teams from "@/db/schema/teams";
import users from "@/db/schema/users";
import { scoreSeasonPicks } from "@/db/utils/score-season-picks";
import type { PicksImportReport } from "@/lib/admin-report";
import { normalizePlayerName, playerNameKey } from "@/lib/players";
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

// Nothing is deleted: a complete row adds or replaces a player's picks (csv or draft) and submits the
// sheet; a sheet submitted on the site is never changed. Whole file in one transaction.
//
// canSeeHidden: for an admin who may not see hidden players, hidden players are left out of the plan (they never
// appear in the report) and any row naming one is dropped without a word, as if the player were not in the pool.
export async function ingestPicks({ year, csvContent, canSeeHidden }: { year: number; csvContent: string; canSeeHidden: boolean }): Promise<PicksImportReport> {
  const config = requireSeasonConfig(year);
  if (config.closed) {
    throw new PicksImportError(`Season ${year} is closed. Check the year selector.`);
  }
  const { columns, rows: fileRows } = readCsv(csvContent);

  return db.transaction(async (tx) => {
    const allTeams = await tx.select({ id: teams.id, name: teams.name }).from(teams);
    const everyone = await tx.select({ id: users.id, name: users.name, isHidden: users.isHidden }).from(users);
    const allUsers = everyone.filter((u) => canSeeHidden || !u.isHidden).map(({ id, name }) => ({ id, name }));
    const nameColumn = columns.find((c) => c.toLowerCase() === "name");
    const hiddenNames = new Set(canSeeHidden ? [] : everyone.filter((u) => u.isHidden).map((u) => playerNameKey(u.name)));
    const rows = nameColumn && hiddenNames.size > 0 ? fileRows.filter((r) => !hiddenNames.has(playerNameKey(r[nameColumn] ?? ""))) : fileRows;
    // the same per-player lock the site's save and submit take, in a fixed order, taken before the
    // submissions are read: a player submitting on the site cannot be overwritten by this file
    for (const id of everyone.map((u) => u.id).sort()) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`picks:${id}:${year}`}))`);
    }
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

    const seasonSubmissions = await tx
      .select({ userId: pickSubmissions.userId, source: pickSubmissions.source })
      .from(pickSubmissions)
      .where(eq(pickSubmissions.season, year))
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
      scores: seasonScores,
      submissions: seasonSubmissions
    });

    const pickRows: (typeof picks.$inferInsert)[] = [];
    const scoreRows: (typeof scorePredictions.$inferInsert)[] = [];
    const submissionRows: (typeof pickSubmissions.$inferInsert)[] = [];
    for (const player of players) {
      let userId = player.userId;
      if (!userId) {
        const [created] = await tx.insert(users).values({ name: normalizePlayerName(player.name) }).returning({ id: users.id });
        userId = created.id;
      }
      for (const pick of player.picks) {
        pickRows.push({ userId, gameId: pick.gameId, winningTeamId: pick.winningTeamId, losingTeamId: pick.losingTeamId, season: year, source: "csv" });
      }
      scoreRows.push({ userId, season: year, score: player.score, source: "csv" });
      submissionRows.push({ userId, season: year, source: "csv" });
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
            source: "csv",
            pointsEarned: null,
            submittedAt: sql`now()`
          },
          // a draft (site) pick is replaced too; a submitted site sheet never reaches here
          setWhere: or(ne(picks.winningTeamId, sql`excluded.winning_team_id`), ne(picks.losingTeamId, sql`excluded.losing_team_id`), ne(picks.source, "csv"))
        });
    }
    for (let i = 0; i < scoreRows.length; i += CHUNK) {
      await tx
        .insert(scorePredictions)
        .values(scoreRows.slice(i, i + CHUNK))
        .onConflictDoUpdate({
          target: [scorePredictions.userId, scorePredictions.season],
          set: { score: sql`excluded.score`, source: "csv" },
          setWhere: or(ne(scorePredictions.score, sql`excluded.score`), ne(scorePredictions.source, "csv"))
        });
    }
    for (let i = 0; i < submissionRows.length; i += CHUNK) {
      await tx.insert(pickSubmissions).values(submissionRows.slice(i, i + CHUNK)).onConflictDoNothing();
    }

    await scoreSeasonPicks(tx, year, { onlyUnscored: config.closed });
    return report;
  });
}
