import { type Standing, type StandingChartRow } from "@/lib/types";
import { apiFetch } from '@/lib/api/client';

export async function getStandings({ numGames, year }: { numGames?: number; year?: number }): Promise<Standing[]> {
  const data = await apiFetch<{ standings: Standing[] }>('/standings', {
    query: { numGames: numGames || undefined, year: year || undefined },
    errorMessage: "Couldn't load the standings. Reload the page to try again.",
    fixedMessage: true
  });
  return data.standings;
}

export async function getStandingsChartData(year?: number): Promise<StandingChartRow[]> {
  return apiFetch<StandingChartRow[]>('/standings/all', {
    query: { year: year || undefined },
    errorMessage: "Couldn't load the standings. Reload the page to try again.",
    fixedMessage: true
  });
}
