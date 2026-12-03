export type LiveStatus = "scheduled" | "in_progress" | "completed";
export type LiveGame = { gameDate: Date | string; isComplete: boolean };

export const LIVE_WINDOW_BEFORE_MS = 10 * 60_000;
export const LIVE_WINDOW_AFTER_MS = 8 * 3_600_000;

function kickoff(game: LiveGame): number {
  return new Date(game.gameDate).getTime();
}

export function isInLiveWindow(game: LiveGame, now: Date): boolean {
  if (game.isComplete) return false;
  const t = now.getTime();
  const k = kickoff(game);
  return t >= k - LIVE_WINDOW_BEFORE_MS && t <= k + LIVE_WINDOW_AFTER_MS;
}

export function deriveLiveStatus(game: LiveGame, now: Date): LiveStatus {
  if (game.isComplete) return "completed";
  return now.getTime() >= kickoff(game) ? "in_progress" : "scheduled";
}

export function displayStatus(game: LiveGame, now: Date): "upcoming" | "live" | "final" {
  if (game.isComplete) return "final";
  const t = now.getTime();
  const k = kickoff(game);
  return t >= k && t <= k + LIVE_WINDOW_AFTER_MS ? "live" : "upcoming";
}

export function formatLiveStatus(game: LiveGame, now: Date): "Final" | "In progress" | "" {
  const status = displayStatus(game, now);
  return status === "final" ? "Final" : status === "live" ? "In progress" : "";
}

export function planLiveStatus(
  rows: { id: string; gameDate: Date; isComplete: boolean; liveStatus: LiveStatus | null }[],
  now: Date,
  closed: boolean
): { id: string; liveStatus: LiveStatus }[] {
  const changes: { id: string; liveStatus: LiveStatus }[] = [];
  for (const row of rows) {
    if (closed && row.isComplete) continue;
    const liveStatus = deriveLiveStatus(row, now);
    if (liveStatus !== row.liveStatus) changes.push({ id: row.id, liveStatus });
  }
  return changes;
}
