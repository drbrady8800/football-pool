import { apiFetch } from '@/lib/api/client';

export async function ingestTeams(year?: number): Promise<string> {
  const data = await apiFetch<{ message: string }>('/teams', {
    method: 'POST',
    query: { year: year || undefined },
    errorMessage: 'Failed to ingest teams'
  });
  return data.message;
}

export async function updateTeams(year?: number): Promise<string> {
  const data = await apiFetch<{ message: string }>('/teams', {
    method: 'PUT',
    query: { year: year || undefined },
    errorMessage: 'Failed to update teams'
  });
  return data.message;
}
