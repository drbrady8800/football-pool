import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';

import { getScoreboard } from '@/lib/api/scoreboard';
import { invalidateSeasonResults, queryKeys } from '@/lib/api/query-keys';
import { type Scoreboard } from '@/lib/scoreboard';

export function useScoreboard(season: number): UseQueryResult<Scoreboard> {
  const client = useQueryClient();
  // Consecutive failed loads: the retry delay doubles (30s, 60s, 120s) and never stops.
  const failures = useRef(0);
  const query = useQuery<Scoreboard>({
    queryKey: queryKeys.scoreboard(season),
    queryFn: async () => {
      try {
        const result = await getScoreboard(season);
        failures.current = 0;
        return result;
      } catch (error) {
        failures.current += 1;
        throw error;
      }
    },
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    // TanStack does not poll a hidden tab.
    // This strip is what drives auto-sync, so a visible tab keeps trying.
    refetchInterval: (q) =>
      failures.current > 0
        ? Math.min(30_000 * 2 ** (failures.current - 1), 120_000)
        : (q.state.data?.pollAfterMs ?? false)
  });

  // A game that turns final after the first load updates the leaderboard, games and player pages.
  const seen = useRef<Set<string> | null>(null);
  const games = query.data?.games;
  useEffect(() => {
    if (!games) return;
    const final = new Set(games.filter((g) => g.status === 'final').map((g) => g.id));
    const before = seen.current;
    seen.current = final;
    if (before && [...final].some((id) => !before.has(id))) void invalidateSeasonResults(client, season);
  }, [games, client, season]);

  return query;
}
