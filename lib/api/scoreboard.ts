import { apiFetch } from '@/lib/api/client';
import { type Scoreboard } from '@/lib/scoreboard';

// Also the visit that starts an auto-update on the server: keep the strip calling this.
export async function getScoreboard(season: number): Promise<Scoreboard> {
  const data = await apiFetch<{ scoreboard: Scoreboard }>('/scoreboard', {
    query: { year: season },
    errorMessage: 'Live scores could not load',
    fixedMessage: true
  });
  return data.scoreboard;
}

export type SyncStatusView = {
  enabled: boolean;
  lastLiveAt: string | null;
  lastFullAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  callsThisMonth: number;
  autoLimit: number;
  callsRemaining: number | null;
};

export async function getSyncStatus(season: number): Promise<SyncStatusView> {
  const data = await apiFetch<{ status: SyncStatusView }>('/admin/sync-status', {
    query: { year: season },
    errorMessage: 'Auto-update status could not load',
    fixedMessage: true
  });
  return data.status;
}
