"use client"
import { type GameWithTeams } from '@/db/types';
import { BaseGameCard } from './base-game-card';

interface PickableGameCardProps {
  game: GameWithTeams;
  selectedTeamId?: string;
  onTeamSelect: (teamId: string) => void;
}

export function PickableGameCard({
  game,
  selectedTeamId,
  onTeamSelect,
}: PickableGameCardProps) {
  return (
    <BaseGameCard
      game={game}
      selectable={true}
      selectedTeamId={selectedTeamId}
      onTeamSelect={onTeamSelect}
    />
  );
}
