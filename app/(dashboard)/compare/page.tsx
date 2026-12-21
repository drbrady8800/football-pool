"use client"
import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { useYear, useYearHref } from '@/lib/contexts/year-context';
import { useSeasonScoring } from '@/lib/api/hooks/use-scoring';
import { useViewer } from '@/components/auth/viewer-context';
import { picksWindow } from '@/lib/pick-lock';
import { compareRows, groupRows, overlap, passPlan } from '@/lib/compare';
import { compareStandings, computeStandings } from '@/lib/scoring';
import { labelPlayer } from '@/lib/players';
import { ComparePicks } from '@/components/compare-picks';
import { PassSummary } from '@/components/pass-summary';
import { PicksHiddenPage } from '@/components/picks-hidden';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import MultiSelect from '@/components/multi-select';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageShell, PageHeading } from '@/components/page';

const MAX_OPPONENTS = 3;
// One summary card per opponent, side by side on wide screens.
const SUMMARY_COLS: Record<number, string> = { 1: 'max-w-3xl', 2: 'lg:grid-cols-2 easy:grid-cols-1', 3: 'lg:grid-cols-3 easy:grid-cols-1' };

export default function ComparePage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <Compare />
    </Suspense>
  );
}

function Compare() {
  const { year } = useYear();
  const yearHref = useYearHref();
  const router = useRouter();
  const params = useSearchParams();
  const viewerId = useViewer()?.playerId ?? null;
  const scoring = useSeasonScoring(year);
  const data = scoring.data;

  const users = React.useMemo(() => (data?.users ?? []).toSorted((a, b) => a.name.localeCompare(b.name)), [data?.users]);
  const standings = React.useMemo(() => (data ? computeStandings(data).toSorted(compareStandings) : []), [data]);

  const framed = (body: React.ReactNode) => (
    <PageShell>
      <PageHeading title="Compare" />
      {body}
    </PageShell>
  );
  if (scoring.isError) return framed(<ErrorState message={scoring.error.message} />);
  if (!data) return framed(<Skeleton className="h-64 w-full" />);

  const window = picksWindow(year, data.games, new Date());
  if (!data.locked && window.state === 'open') return (
    <PicksHiddenPage
      title="Compare"
      window={window}
      unlocks="Compare puts your picks next to other players' picks, game by game, and shows what you would need to pass them."
    />
  );
  if (data.games.length === 0) return framed(<EmptyState title="No games yet for this season. Comparing opens once the games are set." />);
  if (users.length < 2) return framed(<EmptyState title="Comparing needs at least two players this season." />);

  const known = new Set(users.map((u) => u.id));
  const meParam = params.get('me');
  const me = meParam && known.has(meParam) ? meParam : viewerId && known.has(viewerId) ? viewerId : null;
  const meChosen = me ?? users[0].id;
  const vsParam = (params.get('vs') ?? '').split(',').filter((id) => known.has(id) && id !== meChosen);
  let vs = vsParam.slice(0, MAX_OPPONENTS);
  if (!params.has('vs')) {
    const order = standings.map((s) => s.userId);
    const at = order.indexOf(meChosen);
    const other = at > 0 ? order[at - 1] : order[at + 1];
    vs = other ? [other] : [];
  }

  const go = (nextMe: string, nextVs: string[]) => {
    const q = new URLSearchParams({ me: nextMe, vs: nextVs.filter((id) => id !== nextMe).join(',') });
    router.replace(yearHref(`/compare?${q}`), { scroll: false });
  };
  const teamName = (id: string) => data.teams.find((t) => t.id === id)?.name ?? 'a team';
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? '';
  const rows = compareRows(data, [meChosen, ...vs]);

  return (
    <PageShell>
      <PageHeading title="Compare" />
      <div className="grid gap-4 sm:grid-cols-2 easy:grid-cols-1">
        {!viewerId || !known.has(viewerId) || meParam ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="compare-as">Compare as</Label>
            <Select value={meChosen} onValueChange={(v) => go(v, vs)}>
              <SelectTrigger id="compare-as" className="tap-target w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {users.map((u) => <SelectItem key={u.id} value={u.id}>{labelPlayer(u.name, u.isHidden)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        <div className="flex flex-col gap-2">
          <Label htmlFor="compare-with">Compare with (up to {MAX_OPPONENTS})</Label>
          <MultiSelect
            id="compare-with"
            max={MAX_OPPONENTS}
            options={users.filter((u) => u.id !== meChosen).map((u) => ({ value: u.id, label: labelPlayer(u.name, u.isHidden) }))}
            selected={vs}
            onChange={(values) => go(meChosen, values)}
            placeholder="Choose players"
          />
        </div>
      </div>
      {vs.length === 0 ? (
        <EmptyState title="Choose at least one player above to compare picks with." />
      ) : (
        <>
          <section aria-label="Summary" className={`grid items-start gap-4 ${SUMMARY_COLS[vs.length] ?? ''}`}>
            {vs.map((id) => {
              const plan = passPlan(data, meChosen, id);
              if (!plan) return null;
              const theirs = plan.outlook === 'ahead' ? passPlan(data, id, meChosen) : null;
              return (
                <PassSummary
                  key={id}
                  opponentName={nameOf(id)}
                  plan={plan}
                  overlap={overlap(rows, meChosen, id)}
                  theyCanPass={theirs ? theirs.outlook === 'can-pass' || theirs.outlook === 'can-tie' : null}
                  games={data.games}
                  teamName={teamName}
                />
              );
            })}
          </section>
          <ComparePicks
            groups={groupRows(rows)}
            players={[meChosen, ...vs].map((id) => ({ id, name: labelPlayer(nameOf(id), users.find((u) => u.id === id)?.isHidden), you: id === meChosen }))}
            games={data.games}
            teams={data.teams}
          />
        </>
      )}
    </PageShell>
  );
}
