import { type AdminReport } from '@/lib/admin-report';
import { apiFetch } from '@/lib/api/client';

export async function ingestTeams(year?: number): Promise<AdminReport> {
  const data = await apiFetch<{ message: string }>('/teams', {
    method: 'POST',
    query: { year: year || undefined },
    errorMessage: 'Failed to ingest teams'
  });
  return { message: data.message, warnings: [] };
}

export async function updateTeams(year?: number): Promise<AdminReport> {
  const data = await apiFetch<{ message: string }>('/teams', {
    method: 'PUT',
    query: { year: year || undefined },
    errorMessage: 'Failed to update teams'
  });
  return { message: data.message, warnings: [] };
}
