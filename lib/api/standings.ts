import { type Standing, type StandingChartColumn } from "@/lib/types";
import { apiFetch } from '@/lib/api/client';

export async function getStandings({ numGames, year }: { numGames?: number; year?: number }): Promise<Standing[]> {
  const data = await apiFetch<{ standings: Standing[] }>('/standings', {
    query: { numGames: numGames || undefined, year: year || undefined },
    errorMessage: 'Failed to fetch standings',
    fixedMessage: true
  });
  return data.standings;
}

export async function getStandingsChartData(year?: number): Promise<StandingChartColumn[]> {
  return apiFetch<StandingChartColumn[]>('/standings/all', {
    query: { year: year || undefined },
    errorMessage: 'Failed to fetch standings',
    fixedMessage: true
  });
}

export async function getHypotheticalStandings(predictions: Record<string, string>, totalScorePrediction?: number, year?: number): Promise<Standing[]> {
  const data = await apiFetch<{ standings: Standing[] }>('/standings', {
    method: 'POST',
    json: { predictions, totalScorePrediction, year },
    errorMessage: 'Failed to fetch hypothetical standings',
    fixedMessage: true
  });
  return data.standings;
}
