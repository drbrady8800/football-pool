"use client";
import { type GameWithTeams } from "@/db/types";
import { GameCard } from "./game-card";

interface PickableGameCardProps {
  game: GameWithTeams;
  selectedTeamId?: string;
  onTeamSelect: (teamId: string) => void;
}

export function PickableGameCard({ game, selectedTeamId, onTeamSelect }: PickableGameCardProps) {
  return <GameCard game={game} selection={{ teamId: selectedTeamId, onSelect: onTeamSelect }} />;
}
