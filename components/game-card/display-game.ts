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
    return { ...game, homeTeam: winner, awayTeam: loser };
  }
  return game;
}
