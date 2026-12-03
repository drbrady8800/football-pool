"use client";
import { type GameWithTeams, type Team } from "@/db/types";
import { getPickState, opponentOut } from "@/lib/pick-state";
import { type ReachContext } from "@/lib/reach";
import { GameCard } from "./game-card";

interface PlayerGameCardProps {
  game: GameWithTeams;
  selectedWinningTeam: Team;
  losingTeam: Team;
  reach: ReachContext;
  pointsEarned: number | null;
}

export function PlayerGameCard({ game, selectedWinningTeam, losingTeam, reach, pointsEarned }: PlayerGameCardProps) {
  const state = getPickState(game, selectedWinningTeam.id, reach);
  const out = state === "alive" && opponentOut(game, { winningTeamId: selectedWinningTeam.id, losingTeamId: losingTeam.id }, reach);
  return (
    <GameCard
      game={game}
      href={`/games/${game.id}`}
      pick={{ winner: selectedWinningTeam, state, pointsEarned, opponentOut: out ? losingTeam : undefined }}
    />
  );
}
