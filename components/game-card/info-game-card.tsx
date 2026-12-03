"use client"
import { useRouter } from 'next/navigation';

import { type GameWithTeams } from '@/db/types';
import { BaseGameCard } from './base-game-card';
import { useYearHref } from "@/lib/contexts/year-context";

interface InfoGameCardProps {
  game: GameWithTeams;
  isHeader?: boolean;
  className?: string;
}

export function InfoGameCard({
  game,
  isHeader = false,
  className = '',
}: InfoGameCardProps) {
  const router = useRouter();
  const yearHref = useYearHref();

  return (
    <BaseGameCard
      game={game}
      className={`${isHeader ? '' : 'max-w-2xl isolate transition-all duration-300 hover:shadow-lg cursor-pointer group'} ${className}`}
      onClick={!isHeader ? () => router.push(yearHref(`/games/${game.id}`)) : undefined}
    />
  );
}
