"use client"
import React from 'react';

import { useYear } from '@/lib/contexts/year-context';
import { useGames } from '@/lib/api/hooks/use-games';
import { PageShell, PageHeading } from '@/components/page';
import GameList from '@/components/games-list';
import { EmptyState } from '@/components/states/empty-state';

export default function GamesPage() {
  const { year } = useYear()
  const { data: games = [], isLoading } = useGames(year)
  
  // Separate active and completed games
  const isLive = (game: (typeof games)[number]) => !game.isComplete && game.liveStatus === 'in_progress';
  const liveGames = games.filter(isLive);
  const activeGames = games.filter(game => !game.isComplete && !isLive(game));
  const completedGames = games.filter(game => game.isComplete);
  
  const loading = isLoading
  const initialized = !isLoading

  return (
    <PageShell className="gap-8">
      <PageHeading title="Games" />
      {initialized && games.length === 0 ? (
        <EmptyState title="No games yet for this season." />
      ) : (
        <>
          {liveGames.length > 0 && (
            <GameList games={liveGames} isLoading={false} isInitialized title="Live now" />
          )}
          {(loading || activeGames.length > 0) && (
            <GameList games={activeGames} isLoading={loading} isInitialized={initialized} title="Upcoming Games" />
          )}
          {(loading || completedGames.length > 0) && (
            <GameList games={completedGames} isLoading={loading} isInitialized={initialized} title="Completed Games" />
          )}
        </>
      )}
    </PageShell>
  );
}