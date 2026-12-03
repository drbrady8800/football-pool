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
