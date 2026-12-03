import type { GameWithTeams, Team } from "@/db/types";

// The matchup a player card should show. Returns a copy; never mutates the
// game, which is shared through the query cache.
export function getDisplayGame(game: GameWithTeams, winner: Team, loser: Team): GameWithTeams {
  const teamIds = new Set([game.homeTeam?.id, game.awayTeam?.id]);
  if (
    !game.homeTeam ||
    !game.awayTeam ||
    (!game.isComplete && (!teamIds.has(winner.id) || !teamIds.has(loser.id)))
  ) {
    // The real scores belong to the real teams, so they are dropped with them.
    return { ...game, homeTeam: winner, awayTeam: loser, homeTeamScore: null, awayTeamScore: null };
  }
  return game;
}
