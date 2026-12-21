import { and, eq, inArray } from "drizzle-orm";

import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import scorePredictions from "@/db/schema/scorePredictions";
import teams from "@/db/schema/teams";
import users from "@/db/schema/users";
import { isSubmitted } from "@/db/utils/submissions";
import { visibleUserId, visibleUsers } from "@/db/utils/visibility";
import { getSeasonConfig } from "@/config/seasons";
import { toTeamBracket } from "@/lib/reach";
import { type SeasonScoringData } from "@/lib/scoring";

// `canSeeHidden` has no default on purpose: every caller must say whether hidden players may be included
// (canViewHiddenPlayers() in lib/server/viewer.ts). Excluded players have no user row, picks or tiebreaker
// guess in the result, so nothing downstream (tiebreak baseline, counts, ranks) can see them.
export async function loadSeasonScoringData(season: number, canSeeHidden: boolean): Promise<SeasonScoringData> {
  const [userRows, gameRows, pickRows, scorePredictionRows] = await Promise.all([
    db.select({ id: users.id, name: users.name, isHidden: users.isHidden }).from(users).where(visibleUsers(canSeeHidden)),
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
      .where(and(eq(games.season, season), isSubmitted(picks.userId, season), visibleUserId(picks.userId, canSeeHidden))),
    db
      .select({ userId: scorePredictions.userId, score: scorePredictions.score })
      .from(scorePredictions)
      .where(and(eq(scorePredictions.season, season), isSubmitted(scorePredictions.userId, season), visibleUserId(scorePredictions.userId, canSeeHidden)))
  ]);

  return {
    users: userRows,
    games: gameRows,
    picks: pickRows,
    scorePredictions: scorePredictionRows,
    bracket: await loadBracket(season)
  };
}

// The season's bracket with team ids; null when there is none or a team name is not in `teams`.
async function loadBracket(season: number): Promise<SeasonScoringData["bracket"]> {
  const bracket = getSeasonConfig(season)?.bracket;
  if (!bracket) return null;
  const names = [...new Set(bracket.flatMap((s) => s.entrants.flatMap((e) => ("team" in e ? [e.team] : []))))];
  const rows = await db.select({ id: teams.id, name: teams.name }).from(teams).where(inArray(teams.name, names));
  const result = toTeamBracket(bracket, Object.fromEntries(rows.map((r) => [r.name, r.id])));
  if (result.missing.length > 0) {
    console.warn(`Season ${season} bracket: no team named ${result.missing.join(", ")}; using the elimination rule.`);
  }
  return result.bracket;
}
