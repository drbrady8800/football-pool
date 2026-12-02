"use client"
import { useRouter } from 'next/navigation';

import { type GameWithTeams } from '@/db/types';
import { BaseGameCard } from './base-game-card';

interface InfoGameCardProps {
  game: GameWithTeams;
  isHeader?: boolean;
}

export function InfoGameCard({
  game,
  isHeader = false,
}: InfoGameCardProps) {
  const router = useRouter();

  return (
    <BaseGameCard
      game={game}
      className={`${isHeader ? '' : 'max-w-2xl isolate transition-all duration-300 hover:shadow-lg cursor-pointer group'}`}
      onClick={!isHeader ? () => router.push(`/games/${game.id}`) : undefined}
    />
  );
}
