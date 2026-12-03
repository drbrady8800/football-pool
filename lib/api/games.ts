import { type GameWithTeams } from '@/db/types';
import { type GameSyncReport } from '@/lib/admin-report';
import { apiFetch } from '@/lib/api/client';

export async function getGames(year?: number): Promise<GameWithTeams[]> {
  const data = await apiFetch<{ games: GameWithTeams[] }>('/games', {
    query: { year: year || undefined },
    errorMessage: "Couldn't load the games. Reload the page to try again.",
    fixedMessage: true
  });
  return data.games;
}

export async function getGameById(id: string, year?: number): Promise<GameWithTeams> {
  const data = await apiFetch<{ games: GameWithTeams }>(`/games/${id}`, {
    query: { year: year || undefined },
    errorMessage: "Couldn't load this game. Reload the page to try again.",
    fixedMessage: true
  });
  return data.games;
}

export async function ingestGames(year?: number): Promise<GameSyncReport> {
  const data = await apiFetch<{ message: string; report: GameSyncReport }>('/games', {
    method: 'POST',
    query: { year: year || undefined },
    errorMessage: "Couldn't import the games. Try again."
  });
  return data.report;
}

export async function updateGames(year?: number): Promise<GameSyncReport> {
  const data = await apiFetch<{ message: string; report: GameSyncReport }>('/games', {
    method: 'PUT',
    query: { year: year || undefined },
    errorMessage: "Couldn't update the games. Try again."
  });
  return data.report;
}
