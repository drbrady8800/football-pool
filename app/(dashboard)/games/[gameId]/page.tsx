"use client"

import React from 'react';
import SeasonLink from '@/components/season-link';
import { ArrowRight } from 'lucide-react';

import { useYear } from '@/lib/contexts/year-context';
import { useGameById } from '@/lib/api/hooks/use-games';
import { usePicks } from '@/lib/api/hooks/use-picks';
import { GameCardSkeleton, InfoGameCard } from '@/components/game-card';
import { PickSplit, usePickSummaries } from '@/components/pick-split';
import { cardSplit } from '@/lib/pick-summary';
import { type GameWithTeams } from '@/db/types';
import { PicksHidden } from '@/components/picks-hidden';
import { Card, CardHeader, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { type PickWithGameTeamUser } from '@/db/types';
import { PageShell, PageHeading, SectionHeading } from '@/components/page';

function HeaderSplit({ game, year }: { game: GameWithTeams; year: number }) {
  const summaries = usePickSummaries(year);
  if (!game.homeTeam || !game.awayTeam) return null;
  return <PickSplit split={cardSplit(summaries?.[game.id], game.homeTeam.id, game.awayTeam.id)} home={game.homeTeam} away={game.awayTeam} />;
}

export default function GameIdPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = React.use(params)
  const { year } = useYear()
  const { data: game, isLoading: gameLoading } = useGameById(gameId, year)
  const picksQuery = usePicks({ gameId, year })
  const picks = picksQuery.data?.picks ?? []
  const picksLoading = picksQuery.isLoading
  
  const loading = gameLoading || picksLoading;

  if (loading) {
    return (
      <PageShell narrow>
        <Card>
          <CardContent className="p-8">
            <div className="space-y-4">
              <GameCardSkeleton isHeader={true} />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 easy:grid-cols-1">
                <div className="space-y-4">
                  <Skeleton className="h-8 w-1/2" />
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 easy:grid-cols-1">
                    {[...Array(18)].map((_, i) => (
                      <Skeleton key={`home-${i}`} className="h-6" />
                    ))}
                  </div>
                </div>
                <div className="space-y-4">
                  <Skeleton className="h-8 w-1/2" />
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 easy:grid-cols-1">
                    {[...Array(18)].map((_, i) => (
                      <Skeleton key={`away-${i}`} className="h-6" />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </PageShell>
    );
  }

  if (!game) {
    return null;
  }

  if (picksQuery.data?.hidden) {
    return (
      <PageShell narrow className="gap-8">
        <PageHeading title={game.name} />
        <Card>
          <CardHeader className="pb-0">
            <InfoGameCard game={game} isHeader={true} />
            <HeaderSplit game={game} year={year} />
          </CardHeader>
          <CardContent className="pt-6 space-y-4">
            {picks.map(pick => (
              <p key={pick.id}>Your pick: {pick.winningTeam.name}</p>
            ))}
            <PicksHidden window={picksQuery.data.window} />
          </CardContent>
        </Card>
      </PageShell>
    );
  }

  // Get all unique teams from picks
  const uniqueTeams = Array.from(
    new Set(picks.map(pick => pick.winningTeamId))
  ).map(teamId => {
    const pick = picks.find(p => p.winningTeamId === teamId);
    if (!pick) return null;
    return {
      id: teamId,
      team: pick.winningTeam,
      picks: picks.filter(p => p.winningTeamId === teamId)
    };
  }).filter((team): team is NonNullable<typeof team> => team !== null)
    .sort((a, b) => b.picks.length - a.picks.length);

  // Check if we should use the original two-team layout
  const shouldUseTwoTeamLayout = uniqueTeams.length === 2 && game.homeTeamId && game.awayTeamId && 
    uniqueTeams.every(team => team.id === game.homeTeamId || team.id === game.awayTeamId);

  // Helper function to determine if a pick is valid
  const isValidPick = (pick: PickWithGameTeamUser) => {
    if (!game.homeTeamId || !game.awayTeamId) return true;
    return pick.winningTeamId === game.homeTeamId || pick.winningTeamId === game.awayTeamId;
  };

  // Helper function to get pick status class
  const getPickStatusClass = (pick: PickWithGameTeamUser) => {
    if (!isValidPick(pick)) {
      return 'bg-miss/10 hover:bg-miss/20 text-miss';
    }
    
    if (game.isComplete) {
      return game.winningTeamId === pick.winningTeamId 
        ? 'bg-turf/10 hover:bg-turf/20 text-turf'
        : 'bg-miss/10 hover:bg-miss/20 text-miss';
    }
    
    return 'bg-chalk hover:bg-drained text-muted-foreground';
  };

  if (shouldUseTwoTeamLayout && game.homeTeam && game.awayTeam) {
    const homeTeamId = game.homeTeam.id;
    const awayTeamId = game.awayTeam.id;
    const homeTeamPicks = picks.filter(pick => pick.winningTeamId === homeTeamId);
    const awayTeamPicks = picks.filter(pick => pick.winningTeamId === awayTeamId);

    return (
      <PageShell narrow className="gap-8">
        <PageHeading title={game.name} />
        <Card>
          <CardHeader className="pb-0">
            <InfoGameCard game={game} isHeader={true} />
            <HeaderSplit game={game} year={year} />
          </CardHeader>
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 easy:grid-cols-1">
              {/* Home Team Column */}
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: game.homeTeam.primaryColor }}
                    />
                    <SectionHeading level={3} className="text-lg">{game.homeTeam.name} Picks</SectionHeading>
                  </div>
                  <div className="bg-drained text-drained-foreground rounded-pill px-2 py-0.5 text-xs">
                    {homeTeamPicks.length}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 easy:grid-cols-1">
                  {homeTeamPicks.map((pick) => (
                    <SeasonLink 
                      key={pick.id}
                      href={`/leaderboard/${pick.userId}`}
                      className={`group relative flex min-h-10 min-w-0 items-center text-sm py-1 px-2 rounded-control transition-colors ${getPickStatusClass(pick)}`}
                    >
                      <span className="flex min-w-0 flex-1 items-center justify-between gap-1 cursor-pointer">
                        <span className="truncate">{pick.user.name}</span>
                        <ArrowRight aria-hidden className="w-4 h-4 shrink-0" />
                      </span>
                    </SeasonLink>
                  ))}
                </div>
              </div>

              {/* Away Team Column */}
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: game.awayTeam.primaryColor }}
                    />
                    <SectionHeading level={3} className="text-lg">{game.awayTeam.name} Picks</SectionHeading>
                  </div>
                  <div className="bg-drained text-drained-foreground rounded-pill px-2 py-0.5 text-xs">
                    {awayTeamPicks.length}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 easy:grid-cols-1">
                  {awayTeamPicks.map((pick) => (
                    <SeasonLink 
                      key={pick.id}
                      href={`/leaderboard/${pick.userId}`}
                      className={`group relative flex min-h-10 min-w-0 items-center text-sm py-1 px-2 rounded-control transition-colors ${getPickStatusClass(pick)}`}
                    >
                      <span className="flex min-w-0 flex-1 items-center justify-between gap-1">
                        <span className="truncate">{pick.user.name}</span>
                        <ArrowRight aria-hidden className="w-4 h-4 shrink-0" />
                      </span>
                    </SeasonLink>
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </PageShell>
    );
  }

  // Multi-team layout for bracket scenarios or invalid picks
  return (
    <PageShell narrow className="gap-8">
      <PageHeading title={game.name} />
      <Card>
        <CardHeader className="pb-0">
          <InfoGameCard game={game} isHeader={true} />
            <HeaderSplit game={game} year={year} />
        </CardHeader>
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 easy:grid-cols-1">
            {uniqueTeams.map(({ team, picks: teamPicks }) => (
              <div key={team.id} className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: team.primaryColor }}
                    />
                    <SectionHeading level={3} className="truncate">{team.name} Picks</SectionHeading>
                  </div>
                  <div className="bg-drained text-drained-foreground rounded-pill px-2 py-0.5 text-xs">
                    {teamPicks.length}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-y-2">
                  {teamPicks.map((pick) => (
                    <SeasonLink 
                      key={pick.id}
                      href={`/leaderboard/${pick.userId}`}
                      className={`group relative flex min-h-10 min-w-0 items-center text-sm py-1 px-2 rounded-control transition-colors ${getPickStatusClass(pick)}`}
                    >
                      <span className="flex min-w-0 flex-1 items-center justify-between gap-1">
                        <span className="truncate">{pick.user.name}</span>
                        <ArrowRight aria-hidden className="w-4 h-4 shrink-0" />
                      </span>
                    </SeasonLink>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </PageShell>
  );
}
