"use client"
import { useRouter } from 'next/navigation';

import { type GameWithTeams, type Team } from '@/db/types';
import { BaseGameCard, type GameStatus } from './base-game-card';
import { getDisplayGame } from './display-game';
import { getPickStatus, opponentOutLabel, outLabel } from './card-logic';
import { getPickState, opponentOut } from '@/lib/pick-state';
import { type ReachContext } from '@/lib/reach';
import { useYearHref } from "@/lib/contexts/year-context";

interface PlayerGameCardProps {
  game: GameWithTeams;
  selectedWinningTeam: Team;
  selectedLosingTeam: Team;
  reach: ReachContext;
}

export function PlayerGameCard({
  game,
  selectedWinningTeam,
  selectedLosingTeam,
  reach,
}: PlayerGameCardProps) {
  const router = useRouter();
  const yearHref = useYearHref();
  
  // A pending pick that can no longer score shows the red X plus words; a finished one follows its result.
  const dead = getPickState(game, selectedWinningTeam.id, reach) === 'dead';
  const status: GameStatus = dead ? 'incorrect' : getPickStatus(game, selectedWinningTeam.id, []);
  const forceIncorrectPick = dead;
  const opponentIsOut = !dead && opponentOut(game, { winningTeamId: selectedWinningTeam.id, losingTeamId: selectedLosingTeam.id }, reach);

  return (
    <BaseGameCard
      game={getDisplayGame(game, selectedWinningTeam, selectedLosingTeam)}
      forceIncorrectPick={forceIncorrectPick}
      outLabel={dead ? outLabel(game.pointValue) : undefined}
      infoLabel={opponentIsOut ? opponentOutLabel(selectedLosingTeam.name) : undefined}
      status={status}
      selectedTeamId={selectedWinningTeam.id}
      className="max-w-2xl isolate transition-all duration-300 hover:shadow-lg cursor-pointer group"
      onClick={() => router.push(yearHref(`/games/${game.id}`))}
    />
  );
}
