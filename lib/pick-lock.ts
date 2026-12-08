// The pick lock: every pick locks before the season's first kickoff. Pure: callers pass `now`.
type Dated = { gameDate: Date | string };

export function getLockAt(games: Dated[]): Date | null {
  let earliest: number | null = null;
  for (const g of games) {
    const t = new Date(g.gameDate).getTime();
    if (earliest === null || t < earliest) earliest = t;
  }
  return earliest === null ? null : new Date(earliest);
}

export function isLocked(games: Dated[], now: Date): boolean {
  const lockAt = getLockAt(games);
  return lockAt !== null && now.getTime() >= lockAt.getTime();
}

// Before the lock nobody's picks or tiebreaker guesses leave the server; games and players do.
export function hideUntilLock<T extends { games: Dated[]; picks: unknown[]; scorePredictions: unknown[] }>(
  data: T,
  now: Date
): { locked: boolean; lockAt: string | null; data: T } {
  const lockAt = getLockAt(data.games);
  const locked = lockAt !== null && now.getTime() >= lockAt.getTime();
  return {
    locked,
    lockAt: lockAt ? lockAt.toISOString() : null,
    data: locked ? data : { ...data, picks: [], scorePredictions: [] }
  };
}

export type PicksWindow = { season: number; state: "none" | "open" | "locked"; locksAt: string | null };

export function picksWindow(season: number, games: Dated[], now: Date): PicksWindow {
  const lockAt = getLockAt(games);
  if (lockAt === null) return { season, state: "none", locksAt: null };
  return { season, state: isLocked(games, now) ? "locked" : "open", locksAt: lockAt.toISOString() };
}

// Before the lock you see only your own picks.
export function canSeePicks(window: PicksWindow, viewerPlayerId: string | null, ownerId: string): boolean {
  return window.state === "locked" || (viewerPlayerId !== null && viewerPlayerId === ownerId);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function formatCountdown(locksAt: Date, now: Date): string {
  const ms = locksAt.getTime() - now.getTime();
  if (ms <= 0) return "Picks are locked";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "Picks lock in less than a minute";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const parts =
    days > 0 ? [plural(days, "day"), hours > 0 ? plural(hours, "hour") : ""]
    : hours > 0 ? [plural(hours, "hour"), mins > 0 ? plural(mins, "minute") : ""]
    : [plural(mins, "minute")];
  return `Picks lock in ${parts.filter(Boolean).join(" ")}`;
}

// The clock's digits: whole days, hours, minutes and seconds left (all zero once locked).
export function countdownParts(locksAt: Date, now: Date): { days: number; hours: number; minutes: number; seconds: number } {
  const total = Math.max(0, Math.floor((locksAt.getTime() - now.getTime()) / 1000));
  return { days: Math.floor(total / 86_400), hours: Math.floor((total % 86_400) / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 };
}
