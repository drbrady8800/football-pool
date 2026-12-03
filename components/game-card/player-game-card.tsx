"use client"
import { useRouter } from 'next/navigation';

import { type GameWithTeams, type Team } from '@/db/types';
import { BaseGameCard, type GameStatus } from './base-game-card';
import { getDisplayGame } from './display-game';
import { getPickStatus } from './card-logic';
import { useYearHref } from "@/lib/contexts/year-context";

interface PlayerGameCardProps {
  game: GameWithTeams;
  selectedWinningTeam: Team;
  selectedLosingTeam: Team;
  eliminatedTeams: string[];
}

export function PlayerGameCard({
  game,
  selectedWinningTeam,
  selectedLosingTeam,
  eliminatedTeams,
}: PlayerGameCardProps) {
  const router = useRouter();
  const yearHref = useYearHref();
  
  const status: GameStatus = getPickStatus(game, selectedWinningTeam.id, eliminatedTeams);
  const forceIncorrectPick = !game.isComplete && eliminatedTeams.includes(selectedWinningTeam.id);

  return (
    <BaseGameCard
      game={getDisplayGame(game, selectedWinningTeam, selectedLosingTeam)}
      forceIncorrectPick={forceIncorrectPick}
      status={status}
      selectedTeamId={selectedWinningTeam.id}
      className="max-w-2xl isolate transition-all duration-300 hover:shadow-lg cursor-pointer group"
      onClick={() => router.push(yearHref(`/games/${game.id}`))}
    />
  );
}
