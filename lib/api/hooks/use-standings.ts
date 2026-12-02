import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { getStandings, getStandingsChartData, getHypotheticalStandings } from '@/lib/api/standings';
import { queryKeys } from '@/lib/api/query-keys';
import { type Standing, type StandingChartColumn } from '@/lib/types';

export function useStandings(year: number, numGames?: number) {
  return useQuery<Standing[]>({
    queryKey: queryKeys.standings.list(year, numGames),
    queryFn: () => getStandings({ year, numGames }),
  });
}

export function useStandingsChart(year: number) {
  return useQuery<StandingChartColumn[]>({
    queryKey: queryKeys.standings.chart(year),
    queryFn: () => getStandingsChartData(year),
  });
}

export function useHypotheticalStandings({
  season,
  winners,
  totalScore
}: {
  season: number;
  winners: Record<string, string>;
  totalScore?: number;
}) {
  return useQuery<Standing[]>({
    queryKey: queryKeys.standings.hypothetical(season, winners, totalScore),
    queryFn: () => getHypotheticalStandings(winners, totalScore, season),
    enabled: Object.keys(winners).length > 0,
    placeholderData: keepPreviousData
  });
}
