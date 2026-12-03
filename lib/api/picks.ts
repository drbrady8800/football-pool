import { type PickWithGameTeamUser } from '@/db/types';
import { type PicksImportReport } from '@/lib/admin-report';
import { type PicksWindow } from '@/lib/pick-lock';
import { apiFetch } from '@/lib/api/client';

export type PicksResult = { picks: PickWithGameTeamUser[]; hidden: boolean; window: PicksWindow };

interface FetchPicksOptions {
  gameId?: string;
  userId?: string;
  year?: number;
};

export async function getPicks(options: FetchPicksOptions): Promise<PicksResult> {
  const { gameId, userId, year } = options;
  const data = await apiFetch<PicksResult>('/picks', {
    query: { gameId, userId, year },
    errorMessage: "Couldn't load the picks. Reload the page to try again.",
    fixedMessage: true
  });
  return data;
}

export async function ingestPicks(file: File, year?: number): Promise<PicksImportReport> {
  const formData = new FormData();
  formData.append('file', file);

  const data = await apiFetch<{ report: PicksImportReport }>('/picks', {
    method: 'POST',
    query: { year: year || undefined },
    body: formData,
    errorMessage: "Couldn't import the picks. Try again."
  });
  return data.report;
}
