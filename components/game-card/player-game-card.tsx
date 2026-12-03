"use client";
import { type GameWithTeams, type Team } from "@/db/types";
import { getPickState } from "@/lib/pick-state";
import { GameCard } from "./game-card";

interface PlayerGameCardProps {
  game: GameWithTeams;
  selectedWinningTeam: Team;
  selectedLosingTeam: Team;
  eliminatedTeams: string[];
  pointsEarned: number | null;
}

export function PlayerGameCard({ game, selectedWinningTeam, eliminatedTeams, pointsEarned }: PlayerGameCardProps) {
  return (
    <GameCard
      game={game}
      href={`/games/${game.id}`}
      pick={{ winner: selectedWinningTeam, state: getPickState(game, selectedWinningTeam.id, eliminatedTeams), pointsEarned }}
    />
  );
}
