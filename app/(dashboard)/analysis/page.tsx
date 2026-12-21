"use client"
import React from 'react';
import { MoreDetails } from '@/components/states/more-details';

import { useYear } from '@/lib/contexts/year-context';
import { useGames } from '@/lib/api/hooks/use-games';
import { useSeasonScoring } from '@/lib/api/hooks/use-scoring';
import { type GameWithTeams } from '@/db/types';
import { picksWindow } from '@/lib/pick-lock';
import { cardSplit, pickHighlights, summarizePicks } from '@/lib/pick-summary';
import { InfoGameCard } from '@/components/game-card';
import { PickSplit } from '@/components/pick-split';
import { PicksHiddenPage } from '@/components/picks-hidden';
import { HiddenMark } from '@/components/hidden-mark';
import SeasonLink from '@/components/season-link';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { PageShell, PageHeading, SectionHeading } from '@/components/page';

const GRID = 'grid grid-cols-1 lg:grid-cols-2 easy:grid-cols-1 gap-6';

function Section({ title, empty, children }: { title: string; empty: boolean; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <SectionHeading>{title}</SectionHeading>
      {empty ? <EmptyState title="Nothing here yet." /> : <div className={GRID}>{children}</div>}
    </section>
  );
}

function Item({ game, children }: { game: GameWithTeams; children: React.ReactNode }) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <InfoGameCard game={game} />
      <p>{children}</p>
    </div>
  );
}

export default function AnalysisPage() {
  const { year } = useYear();
  const scoring = useSeasonScoring(year);
  const gamesQuery = useGames(year);
  const data = scoring.data;
  const summaries = React.useMemo(() => (data ? summarizePicks(data) : {}), [data]);
  const highlights = React.useMemo(() => (data ? pickHighlights(data, summaries) : null), [data, summaries]);

  const framed = (body: React.ReactNode) => (
    <PageShell>
      <PageHeading title="Picks analysis" />
      {body}
    </PageShell>
  );
  if (scoring.isError) return framed(<ErrorState message={scoring.error.message} />);
  if (!data || !highlights || gamesQuery.isLoading) return framed(<Skeleton className="h-64 w-full" />);
  const window = picksWindow(year, data.games, new Date());
  if (!data.locked && window.state === 'open') return (
    <PicksHiddenPage
      title="Picks analysis"
      window={window}
      unlocks="Picks analysis shows how the pool split on each game and who went against the crowd."
    />
  );
  if (data.games.length === 0) return framed(<EmptyState title="No games yet for this season." />);

  const gameOf = (id: string) => (gamesQuery.data ?? []).find((g) => g.id === id);
  const teamName = (id: string) => data.teams.find((t) => t.id === id)?.name ?? 'a team';
  const countFor = (gameId: string, teamId: string) => summaries[gameId]?.teams.find((t) => t.teamId === teamId)?.count ?? 0;
  const nameLinks = (ids: string[]) =>
    ids.map((id, i) => {
      const who = data.users.find((u) => u.id === id);
      const name = who?.name ?? 'Someone';
      const sep = i === 0 ? '' : i === ids.length - 1 ? ' and ' : ', ';
      return <React.Fragment key={id}>{sep}<SeasonLink href={`/leaderboard/${id}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{name}</SeasonLink>{who?.isHidden && <> <HiddenMark /></>}</React.Fragment>;
    });

  const all = [...(gamesQuery.data ?? [])].sort(
    (a, b) => Number(a.isComplete) - Number(b.isComplete) || new Date(a.gameDate).getTime() - new Date(b.gameDate).getTime()
  );

  return (
    <PageShell className="gap-8">
      <PageHeading title="Picks analysis" />
      <Section title="Almost everyone agrees" empty={highlights.locks.length === 0}>
        {highlights.locks.map((l) => {
          const game = gameOf(l.gameId);
          return game && <Item key={l.gameId} game={game}>{countFor(l.gameId, l.teamId)} of {summaries[l.gameId].pickers} picked {teamName(l.teamId)}</Item>;
        })}
      </Section>
      <Section title="Against the crowd" empty={highlights.againstTheCrowd.length === 0}>
        {highlights.againstTheCrowd.map((c) => {
          const game = gameOf(c.gameId);
          return game && <Item key={`${c.gameId}-${c.teamId}`} game={game}>Only {nameLinks(c.userIds)} picked {teamName(c.teamId)}</Item>;
        })}
      </Section>
      <Section title="Biggest upsets" empty={highlights.upsets.length === 0}>
        {highlights.upsets.map((u) => {
          const game = gameOf(u.gameId);
          return game && (
            <Item key={u.gameId} game={game}>
              {u.count === 0 ? `Nobody picked ${teamName(u.teamId)}, and they won` : `Only ${u.count} of ${u.pickers} picked ${teamName(u.teamId)}, and they won`}
            </Item>
          );
        })}
      </Section>
      <MoreDetails label="More: every game">
      <section className="flex flex-col gap-3">
        <SectionHeading>Every game</SectionHeading>
        <div className={GRID}>
          {all.map((game) => (
            <div key={game.id} className="flex w-full min-w-0 flex-col gap-2">
              <InfoGameCard game={game} />
              {game.homeTeam && game.awayTeam && (
                <PickSplit split={cardSplit(summaries[game.id], game.homeTeam.id, game.awayTeam.id)} home={game.homeTeam} away={game.awayTeam} />
              )}
            </div>
          ))}
        </div>
      </section>
      </MoreDetails>
    </PageShell>
  );
}
