'use client';

import React from 'react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SeasonHistory } from '@/components/season-history';
import { PicksHidden } from '@/components/picks-hidden';
import { PlayerGameCard, GameCardSkeleton } from '@/components/game-card';

import { useYear } from '@/lib/contexts/year-context';
import { usePicks } from '@/lib/api/hooks/use-picks';
import { useEliminatedTeams } from '@/lib/api/hooks/use-games';
import { useStandings } from '@/lib/api/hooks/use-standings';
import { useUserById } from '@/lib/api/hooks/use-users';
import { isLastPlace, isFirstPlace, hasSpread } from '@/lib/utils'; 

function LoadingState() {
  return (
    <Card>
      <CardHeader className="flex md:flex-row flex-col gap-4 space-y-0 md:items-center justify-between">
        <Skeleton className="h-8 w-48" /> {/* Name */}
        <div className='mt-1.5 flex md:flex-row flex-col gap-4'>
          <Skeleton className="h-6 w-20" /> {/* Points Badge */}
          <Skeleton className="h-6 w-24" /> {/* Max Points Badge */}
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 justify-items-center">
          {[...Array(6)].map((_, index) => (
            <GameCardSkeleton key={index} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function PersonPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = React.use(params);
  const { year } = useYear();
  // Phase 6: when this is the viewer's own page and picks are open, add a `Change my picks` link here.
  const picksQuery = usePicks({ userId, year });
  const standingsQuery = useStandings(year);
  const { data: player } = useUserById(userId);
  const { data: eliminatedTeams = [] } = useEliminatedTeams(year);
  const picksData = picksQuery.data?.picks ?? [];
  const picksLoading = picksQuery.isLoading;
  const { data: standingsData = [], isLoading: standingsLoading } = standingsQuery;

  // Sort picks by game date
  const picks = React.useMemo(() => {
    return [...picksData].sort((a, b) => {
      return a.game.gameDate < b.game.gameDate ? -1 : 1;
    });
  }, [picksData]);

  const standings = standingsData;

  const isLoading = picksLoading || standingsLoading;

  const userInfo = standings.find(standing => standing.userId === userId);
  const isInFirstPlace = userInfo && hasSpread(standings) ? isFirstPlace(userInfo, standings) : false;
  const isInLastPlace = userInfo && hasSpread(standings) ? isLastPlace(userInfo, standings) : false;

  const failedQuery = picksQuery.isError ? picksQuery : standingsQuery.isError ? standingsQuery : null;

  if (failedQuery) {
    return (
      <div className="w-full mx-auto px-4">
        <Card>
          <CardContent className="flex items-center justify-center py-8">
            <p className="text-red-500">{failedQuery.error.message}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="w-full mx-auto px-4 space-y-8">
        <LoadingState />
      </div>
    );
  }

  return (
    <div className="w-full mx-auto px-4 space-y-8">
      <Card>
      <CardHeader>
        <div className="flex flex-col gap-4">
          {/* Title row */}
          <div className="flex flex-row items-center justify-between">
            <div className="flex flex-row items-center gap-4">
              <CardTitle>{userInfo?.name ?? player?.name}'s Picks</CardTitle>
              {isInFirstPlace && (
                <span className="text-2xl" role="img" aria-label="Crown">
                  👑
                </span>
              )}
              {isInLastPlace && (
                <span className="text-2xl" role="img" aria-label="Last Place">
                  🚽       
                </span>
              )}
            </div>
            {userInfo && (
              <div className="flex-col sm:flex-row gap-4 hidden sm:flex">
                <Badge className="text-base sm:text-sm w-fit">
                  {userInfo.points} points
                </Badge>
                <Badge variant="outline" className="text-base sm:text-sm w-fit">
                  Max: {userInfo.maxPoints} points
                </Badge>
              </div>
            )}
          </div>
          
          {/* Points row - stack on mobile, horizontal on desktop */}
          {userInfo && (
            <div className="flex flex-col sm:flex-row gap-4 sm:hidden">
              <Badge className="text-base sm:text-sm w-fit">
                {userInfo.points} points
              </Badge>
              <Badge variant="outline" className="text-base sm:text-sm w-fit">
                Max: {userInfo.maxPoints} points
              </Badge>
            </div>
          )}
        </div>
      </CardHeader>
        <SeasonHistory userId={userId} year={year} />
        <CardContent>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 justify-items-center">
            {picksQuery.data?.hidden ? (
              <PicksHidden window={picksQuery.data.window} />
            ) : picks && picks.length > 0 ? (
              picks.map(pick => {
                return (
                  <PlayerGameCard
                    game={pick.game} 
                    selectedWinningTeam={pick.winningTeam}
                    selectedLosingTeam={pick.losingTeam}
                    eliminatedTeams={eliminatedTeams}
                    key={pick.id} 
                  />
                );
              })
            ) : (
              <p className="text-muted-foreground">No picks for {year} yet.</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
