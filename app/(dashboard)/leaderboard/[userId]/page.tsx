'use client';

import React from 'react';

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SeasonHistory } from '@/components/season-history';
import { PicksHidden } from '@/components/picks-hidden';
import SeasonLink from '@/components/season-link';
import { useViewer } from '@/components/auth/viewer-context';
import { PlayerGameCard, GameCardSkeleton } from '@/components/game-card';

import { useYear } from '@/lib/contexts/year-context';
import { type PickWithGameTeamUser } from '@/db/types';
import { usePicks } from '@/lib/api/hooks/use-picks';
import { useEliminatedTeams } from '@/lib/api/hooks/use-games';
import { useStandings } from '@/lib/api/hooks/use-standings';
import { useUserById } from '@/lib/api/hooks/use-users';
import { groupPicks } from '@/lib/pick-state';
import { isLastPlace, isFirstPlace, hasSpread } from '@/lib/utils'; 

const NO_PICKS: PickWithGameTeamUser[] = [];

function LoadingState() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-6 w-32" />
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

const NONE: string[] = [];

export default function PersonPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = React.use(params);
  const { year } = useYear();
  const viewer = useViewer();
  const picksQuery = usePicks({ userId, year });
  const standingsQuery = useStandings(year);
  const { data: player } = useUserById(userId);
  const { data: eliminatedTeams = NONE, isLoading: eliminatedLoading } = useEliminatedTeams(year);
  const picksData = picksQuery.data?.picks ?? NO_PICKS;
  const picksLoading = picksQuery.isLoading;
  const { data: standingsData = [], isLoading: standingsLoading } = standingsQuery;

  const groups = React.useMemo(() => groupPicks(picksData, eliminatedTeams), [picksData, eliminatedTeams]);

  const standings = standingsData;

  const isLoading = picksLoading || standingsLoading || eliminatedLoading;

  const userInfo = standings.find(standing => standing.userId === userId);
  const isInFirstPlace = userInfo && hasSpread(standings) ? isFirstPlace(userInfo, standings) : false;
  const isInLastPlace = userInfo && hasSpread(standings) ? isLastPlace(userInfo, standings) : false;

  const failedQuery = picksQuery.isError ? picksQuery : standingsQuery.isError ? standingsQuery : null;

  if (failedQuery) {
    return (
      <div className="w-full mx-auto">
        <Card>
          <CardContent className="flex items-center justify-center py-8">
            <p role="alert" className="text-miss">{failedQuery.error.message}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="w-full mx-auto space-y-8">
        <LoadingState />
      </div>
    );
  }

  const name = userInfo?.name ?? player?.name ?? picksData[0]?.user.name;
  const hasAlive = groups.alive.length > 0;
  const sections = [
    { label: 'Still alive', picks: groups.alive },
    { label: 'Out', picks: groups.dead },
    { label: 'Finished', picks: groups.finished }
  ].filter((g) => g.picks.length > 0);

  return (
    <div className="w-full mx-auto space-y-8">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <CardTitle className="min-w-0 truncate text-3xl">{name ? `${name}'s picks` : 'Picks'}</CardTitle>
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
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-display text-4xl font-extrabold tabular-nums">
                {userInfo.points} <span className="text-xl">{userInfo.points === 1 ? 'point' : 'points'}</span>
              </span>
              {hasAlive && userInfo.maxPoints != null && userInfo.maxPoints > userInfo.points && (
                <span className="text-sm text-muted-foreground">Up to {userInfo.maxPoints - userInfo.points} more</span>
              )}
            </p>
          )}
          {viewer?.playerId === userId && picksQuery.data?.window.state === 'open' && (
            <SeasonLink href="/picks" className="min-h-11 w-fit content-center text-ink underline underline-offset-4">
              Change my picks
            </SeasonLink>
          )}
        </CardHeader>
        <SeasonHistory userId={userId} year={year} />
        <CardContent>
          {picksQuery.data?.hidden ? (
            <PicksHidden window={picksQuery.data.window} />
          ) : sections.length > 0 ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 justify-items-center">
              {sections.map(({ label, picks }) => (
                <React.Fragment key={label}>
                  <h2 className="col-span-1 xl:col-span-2 w-full mt-2 font-display text-2xl font-bold first:mt-0">
                    {label} ({picks.length})
                  </h2>
                  {picks.map((pick) => (
                    <PlayerGameCard
                      game={pick.game}
                      selectedWinningTeam={pick.winningTeam}
                      selectedLosingTeam={pick.losingTeam}
                      eliminatedTeams={eliminatedTeams}
                      key={pick.id}
                    />
                  ))}
                </React.Fragment>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground">No picks yet for this season.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
