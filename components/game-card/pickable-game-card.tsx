"use client"
import { type GameWithTeams } from '@/db/types';
import { BaseGameCard } from './base-game-card';

interface PickableGameCardProps {
  game: GameWithTeams;
  selectedTeamId?: string;
  onTeamSelect: (teamId: string) => void;
  seeds?: Record<string, number>;
}

export function PickableGameCard({
  game,
  selectedTeamId,
  onTeamSelect,
  seeds,
}: PickableGameCardProps) {
  return (
    <BaseGameCard
      game={game}
      selectable={true}
      selectedTeamId={selectedTeamId}
      onTeamSelect={onTeamSelect}
      seeds={seeds}
    />
  );
}
