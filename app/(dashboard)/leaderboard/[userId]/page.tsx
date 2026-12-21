'use client';

import { Sticker } from "@/components/ui/sticker";
import React from 'react';

import { PageShell, PageHeading, SectionHeading } from "@/components/page";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MoreDetails } from '@/components/states/more-details';
import { SeasonHistory } from '@/components/season-history';
import { PicksHidden } from '@/components/picks-hidden';
import { HiddenMark } from '@/components/hidden-mark';
import SeasonLink from '@/components/season-link';
import { Button } from '@/components/ui/button';
import { useViewer } from '@/components/auth/viewer-context';
import { PlayerGameCard, GameCardSkeleton } from '@/components/game-card';

import { useYear } from '@/lib/contexts/year-context';
import { type PickWithGameTeamUser } from '@/db/types';
import { usePicks } from '@/lib/api/hooks/use-picks';
import { useSeasonScoring } from '@/lib/api/hooks/use-scoring';
import { getChampionshipTotal, reachContext } from '@/lib/scoring';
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 justify-items-center easy:grid-cols-1">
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
  const viewerId = useViewer()?.playerId ?? null;
  const picksQuery = usePicks({ userId, year });
  const standingsQuery = useStandings(year);
  const { data: player } = useUserById(userId);
  const scoringQuery = useSeasonScoring(year);
  const picksData = picksQuery.data?.picks ?? NO_PICKS;
  const picksLoading = picksQuery.isLoading;
  const { data: standingsData = [], isLoading: standingsLoading } = standingsQuery;

  const reach = React.useMemo(
    () => reachContext(scoringQuery.data?.games ?? [], scoringQuery.data?.bracket ?? null),
    [scoringQuery.data]
  );
  const groups = React.useMemo(() => groupPicks(picksData, reach), [picksData, reach]);

  const standings = standingsData;

  const isLoading = picksLoading || standingsLoading || scoringQuery.isLoading;

  const userInfo = standings.find(standing => standing.userId === userId);
  const isInFirstPlace = userInfo && hasSpread(standings) ? isFirstPlace(userInfo, standings) : false;
  const isInLastPlace = userInfo && hasSpread(standings) ? isLastPlace(userInfo, standings) : false;

  const failedQuery = picksQuery.isError ? picksQuery : standingsQuery.isError ? standingsQuery : scoringQuery.isError ? scoringQuery : null;

  if (failedQuery) {
    return (
      <PageShell>
        <Card>
          <CardContent className="flex items-center justify-center py-8">
            <p role="alert" className="text-miss">{failedQuery.error.message}</p>
          </CardContent>
        </Card>
      </PageShell>
    );
  }

  if (isLoading) {
    return (
      <PageShell className="gap-8">
        <LoadingState />
      </PageShell>
    );
  }

  const finalTotal = scoringQuery.data ? getChampionshipTotal(scoringQuery.data.games) : null;
  const guess = userInfo?.predictedTotal ?? null;
  const name = userInfo?.name ?? player?.name ?? picksData[0]?.user.name;
  const hasAlive = groups.alive.length > 0;
  const sections = [
    { label: 'Still alive', picks: groups.alive },
    { label: 'Out', picks: groups.dead },
    { label: 'Finished', picks: groups.finished }
  ].filter((g) => g.picks.length > 0);

  return (
    <PageShell className="gap-8">
      <PageHeading
        title={
          <span className="flex items-center gap-3">
            <span className="min-w-0 truncate">{name ? `${name}'s picks` : 'Picks'}</span>
            {userInfo?.isHidden && <HiddenMark />}
            {isInFirstPlace && (
              <Sticker variant="crown" label="First place" />
            )}
            {isInLastPlace && (
              <Sticker variant="bowl" label="Last place" />
            )}
          </span>
        }
      />
      <Card>
        <CardHeader>
          {userInfo && (
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-display text-4xl font-extrabold tabular-nums">
                {userInfo.points} <span className="text-xl">{userInfo.points === 1 ? 'point' : 'points'}</span>
              </span>
              {hasAlive && userInfo.maxPoints != null && userInfo.maxPoints > userInfo.points && (
                <MoreDetails label="More: points still possible"><span className="text-sm text-muted-foreground">Up to {userInfo.maxPoints - userInfo.points} more</span></MoreDetails>
              )}
            </div>
          )}
          {viewerId === userId && picksQuery.data?.window.state === 'open' && (
            <SeasonLink href="/picks" className="min-h-11 w-fit content-center text-ink underline underline-offset-4">
              My picks page
            </SeasonLink>
          )}
          {viewerId && viewerId !== userId && !picksQuery.data?.hidden && standings.some((s) => s.userId === viewerId) && (
            <Button asChild variant="outline" className="tap-target w-fit">
              <SeasonLink href={`/compare?me=${viewerId}&vs=${userId}`}>Compare with me</SeasonLink>
            </Button>
          )}
          {userInfo && scoringQuery.data?.locked && (
            <p className="text-sm text-muted-foreground">
              {guess === null
                ? 'No tiebreaker guess'
                : finalTotal === null
                  ? `Tiebreaker guess: ${guess} total points in the final`
                  : `Tiebreaker guess: ${guess} total points in the final (actual ${finalTotal})`}
            </p>
          )}
        </CardHeader>
        <MoreDetails label="More: season history">
          <SeasonHistory userId={userId} year={year} />
        </MoreDetails>
        <CardContent>
          {picksQuery.data?.hidden ? (
            <PicksHidden window={picksQuery.data.window} />
          ) : sections.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 justify-items-center easy:grid-cols-1">
              {sections.map(({ label, picks }) => (
                <React.Fragment key={label}>
                  <SectionHeading className="col-span-1 lg:col-span-2 easy:col-span-1 w-full mt-2 first:mt-0">
                    {label} ({picks.length})
                  </SectionHeading>
                  {picks.map((pick) => (
                    <PlayerGameCard
                      game={pick.game}
                      selectedWinningTeam={pick.winningTeam}
                      selectedLosingTeam={pick.losingTeam}
                      reach={reach}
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
    </PageShell>
  );
}
