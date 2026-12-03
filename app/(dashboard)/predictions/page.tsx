"use client"
import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { useYear, useYearHref } from '@/lib/contexts/year-context';
import { useGames } from '@/lib/api/hooks/use-games';
import { useSeasonScoring } from '@/lib/api/hooks/use-scoring';
import { useViewer } from '@/components/auth/viewer-context';
import { type GameWithTeams, type Team } from '@/db/types';
import { getRound } from '@/lib/cfp';
import { picksWindow } from '@/lib/pick-lock';
import { decodeScenario, encodeScenario, projectStandings, pruneScenario, scenarioMatchups, type Scenario } from '@/lib/scenario';
import { PickableGameCard } from '@/components/game-card';
import { PicksHidden } from '@/components/picks-hidden';
import ScorePredictionForm from '@/components/score-prediction-form';
import Leaderboard from '@/components/leaderboard';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const ROUND_HEADINGS = { first: 'First round', quarterfinal: 'Quarterfinals', semifinal: 'Semifinals', championship: 'Championship' } as const;
const ROUND_NAMES = { first: 'First Round', quarterfinal: 'Quarterfinal', semifinal: 'Semifinal', championship: 'Championship' } as const;
const SHOW_TOP = 5;

export default function PredictionsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <WhatIf />
    </Suspense>
  );
}

function WhatIf() {
  const { year } = useYear();
  const yearHref = useYearHref();
  const router = useRouter();
  const params = useSearchParams();
  const viewerId = useViewer()?.playerId ?? null;
  const scoring = useSeasonScoring(year);
  const gamesQuery = useGames(year);
  const [notes, setNotes] = React.useState<string[]>([]);
  const [showEveryone, setShowEveryone] = React.useState(false);
  const data = scoring.data;
  const [resetKey, setResetKey] = React.useState(0);

  const scenario = React.useMemo<Scenario>(() => {
    if (!data) return { winners: {}, finalScore: null };
    return pruneScenario(data, decodeScenario(new URLSearchParams(params.toString()), data)).scenario;
  }, [data, params]);

  // Latest scenario, so two updates in one tick (a score and the winner it implies) compose.
  const latest = React.useRef(scenario);
  latest.current = scenario;

  const cardGames = React.useMemo(() => new Map((gamesQuery.data ?? []).map((g) => [g.id, g])), [gamesQuery.data]);
  const teams = React.useMemo(() => {
    const map = new Map<string, Team>();
    for (const g of gamesQuery.data ?? []) {
      if (g.homeTeam) map.set(g.homeTeam.id, g.homeTeam);
      if (g.awayTeam) map.set(g.awayTeam.id, g.awayTeam);
    }
    for (const t of data?.teams ?? []) if (!map.has(t.id)) map.set(t.id, t as Team);
    return map;
  }, [gamesQuery.data, data?.teams]);
  const matchups = React.useMemo(() => (data ? scenarioMatchups(data, scenario.winners) : {}), [data, scenario.winners]);
  const projected = React.useMemo(() => (data ? projectStandings(data, scenario) : []), [data, scenario]);

  if (scoring.isError) return <ErrorState message={scoring.error.message} />;
  if (!data || gamesQuery.isLoading) return <Skeleton className="h-64 w-full" />;

  const window = picksWindow(year, data.games, new Date());
  if (!data.locked && window.state === 'open') return <PicksHidden window={window} />;
  const pending = data.games.filter((g) => !g.isComplete);
  if (pending.length === 0) return <EmptyState title="No games left to play this season." />;

  const gameLabel = (gameId: string) => {
    const g = data.games.find((x) => x.id === gameId);
    if (!g) return 'a game';
    return g.cfpSlot !== null ? `the ${ROUND_NAMES[getRound(g.cfpSlot)]}` : g.name ?? 'a bowl game';
  };
  const setScenario = (change: (current: Scenario) => Scenario) => {
    const { scenario: pruned, removed } = pruneScenario(data, change(latest.current));
    latest.current = pruned;
    setNotes(removed.map((r) => `Removed ${teams.get(r.teamId)?.name ?? 'a team'} from ${gameLabel(r.gameId)}: it no longer plays there.`));
    router.replace(yearHref(`/predictions?${encodeScenario(pruned)}`), { scroll: false });
  };
  const choose = (gameId: string, teamId: string) => {
    setScenario((current) => {
      const winners = { ...current.winners };
      if (winners[gameId] === teamId) delete winners[gameId];
      else winners[gameId] = teamId;
      return { ...current, winners };
    });
  };
  const clearAll = () => {
    setNotes([]);
    latest.current = { winners: {}, finalScore: null };
    setResetKey((k) => k + 1);
    router.replace(yearHref('/predictions'), { scroll: false });
  };

  const cardFor = (id: string): { game: GameWithTeams; open: boolean } | null => {
    const base = cardGames.get(id);
    const scoringGame = data.games.find((g) => g.id === id);
    if (!base || !scoringGame) return null;
    const sides = matchups[id] ?? [scoringGame.homeTeamId, scoringGame.awayTeamId];
    const homeTeam = sides[0] ? teams.get(sides[0]) ?? null : null;
    const awayTeam = sides[1] ? teams.get(sides[1]) ?? null : null;
    return { game: { ...base, homeTeamId: sides[0], awayTeamId: sides[1], homeTeam, awayTeam }, open: !!homeTeam && !!awayTeam };
  };

  const byDate = (a: { gameDate: Date | string; id: string }, b: { gameDate: Date | string; id: string }) =>
    new Date(a.gameDate).getTime() - new Date(b.gameDate).getTime() || a.id.localeCompare(b.id);
  const bowls = pending.filter((g) => g.cfpSlot === null).toSorted(byDate);
  const playoff = pending.filter((g) => g.cfpSlot !== null).toSorted((a, b) => a.cfpSlot! - b.cfpSlot!);
  const rounds = (['first', 'quarterfinal', 'semifinal', 'championship'] as const)
    .map((round) => ({ round, games: playoff.filter((g) => getRound(g.cfpSlot!) === round) }))
    .filter((r) => r.games.length > 0);

  const renderGame = (id: string, isFinal: boolean) => {
    const card = cardFor(id);
    if (!card) return null;
    return (
      <div key={id} className="flex flex-col gap-1">
        <PickableGameCard game={card.game} selectedTeamId={scenario.winners[id]} onTeamSelect={(teamId) => choose(id, teamId)} />
        {!card.open && <p className="text-sm text-muted-foreground">Pick the earlier game first</p>}
        {isFinal && card.open && (
          <ScorePredictionForm
            key={`${card.game.homeTeamId}-${card.game.awayTeamId}-${resetKey}`}
            initialScores={scenario.finalScore}
            game={card.game}
            selectedTeamId={scenario.winners[id] ?? ''}
            onTeamSelect={(teamId) => choose(id, teamId)}
            onScorePrediction={(_, s) =>
              setScenario((current) => ({ ...current, finalScore: Number.isFinite(s.homeScore) && Number.isFinite(s.awayScore) ? { home: s.homeScore, away: s.awayScore } : null }))
            }
          />
        )}
      </div>
    );
  };

  const projection = Object.fromEntries(projected.map((s) => [s.userId, { move: s.move, outlook: s.outlook }]));
  const sorted = projected.toSorted((a, b) => a.rank - b.rank);
  const shown = new Set(sorted.slice(0, SHOW_TOP).map((s) => s.userId));
  if (viewerId && projected.some((s) => s.userId === viewerId)) shown.add(viewerId);
  const hasChanges = Object.keys(scenario.winners).length > 0 || scenario.finalScore !== null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-tap">
        <p className="max-w-prose text-muted-foreground">This is only a what-if. Nothing here changes anyone&apos;s picks.</p>
        <Button variant="outline" className="tap-target" onClick={clearAll} disabled={!hasChanges}>Clear all</Button>
      </div>
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start easy:flex-col">
        <Card className="lg:sticky lg:top-4 lg:order-2 lg:w-96 lg:shrink-0 easy:static easy:w-full">
          <CardHeader><CardTitle>Projected standings</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Leaderboard condensed standingsOverride={projected} projection={projection} visibleIds={showEveryone ? undefined : shown} />
            {projected.length > shown.size && (
              <Button variant="outline" className="tap-target" aria-expanded={showEveryone} onClick={() => setShowEveryone((v) => !v)}>
                {showEveryone ? 'Show fewer' : 'Show everyone'}
              </Button>
            )}
          </CardContent>
        </Card>
        <div className="flex min-w-0 flex-1 flex-col gap-8 lg:order-1">
          <p role="status" aria-live="polite" className="text-sm font-semibold empty:sr-only">
            {notes.map((n) => <span key={n} className="block">{n}</span>)}
          </p>
          {bowls.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-display text-2xl font-bold">Bowls</h2>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 justify-items-center easy:grid-cols-1">{bowls.map((g) => renderGame(g.id, false))}</div>
            </section>
          )}
          {rounds.length > 0 && (
            <section className="flex flex-col gap-6">
              <h2 className="font-display text-2xl font-bold">Playoff</h2>
              {rounds.map(({ round, games }) => (
                <div key={round} className="flex flex-col gap-3">
                  <h3 className="font-display text-xl font-bold">{ROUND_HEADINGS[round]}</h3>
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 justify-items-center easy:grid-cols-1">{games.map((g) => renderGame(g.id, round === 'championship'))}</div>
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
