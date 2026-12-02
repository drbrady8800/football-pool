import { type PickWithGameTeamUser } from '@/db/types';
import { type AdminReport } from '@/lib/admin-report';
import { apiFetch } from '@/lib/api/client';

interface FetchPicksOptions {
  gameId?: string;
  userId?: string;
  year?: number;
};

export async function getPicks(options: FetchPicksOptions): Promise<PickWithGameTeamUser[]> {
  const { gameId, userId, year } = options;
  const data = await apiFetch<{ picks: PickWithGameTeamUser[] }>('/picks', {
    query: { gameId, userId, year },
    errorMessage: 'Failed to fetch picks',
    fixedMessage: true
  });
  return data.picks;
}

export async function ingestPicks(file: File, year?: number): Promise<AdminReport> {
  const formData = new FormData();
  formData.append('file', file);

  const data = await apiFetch<{ message: string }>('/picks', {
    method: 'POST',
    query: { year: year || undefined },
    body: formData,
    errorMessage: 'Failed to ingest picks'
  });
  return { message: data.message, warnings: [] };
}
