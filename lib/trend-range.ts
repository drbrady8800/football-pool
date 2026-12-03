export type RangeRow = { gameId: string; gameDate: string; isCfp: boolean };
export type TrendRange =
  | { preset: "all" | "cfp" | "last7" }
  | { preset: "custom"; fromGameId: string; toGameId: string };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// The rows to draw. last7 counts back from the last finished game, not from today.
export function sliceTimeline<T extends RangeRow>(rows: T[], range: TrendRange): T[] {
  if (range.preset === "all") return rows;
  if (range.preset === "cfp") return rows.filter((r) => r.isCfp);
  if (range.preset === "last7") {
    const times = rows.map((r) => new Date(r.gameDate).getTime());
    const start = Math.max(...times) - WEEK_MS;
    return rows.filter((_, i) => times[i] >= start);
  }
  if (range.preset !== "custom") return rows;
  const from = rows.findIndex((r) => r.gameId === range.fromGameId);
  const to = rows.findIndex((r) => r.gameId === range.toGameId);
  if (from === -1 || to === -1) return rows;
  return rows.slice(Math.min(from, to), Math.max(from, to) + 1);
}

export const HIGHLIGHT_SLOTS = 5;

// Top players on the last row: points descending, then id.
export function topPlayers(rows: { points: Record<string, number> }[], n = HIGHLIGHT_SLOTS): string[] {
  const last = rows.at(-1);
  if (!last) return [];
  return Object.entries(last.points)
    .toSorted(([ai, ap], [bi, bp]) => bp - ap || ai.localeCompare(bi))
    .slice(0, n)
    .map(([id]) => id);
}

// A player keeps their slot (and color) when others change; a new one takes the first free slot.
export function assignSlots(slots: (string | null)[], selected: string[]): (string | null)[] {
  const next = slots.map((id) => (id !== null && selected.includes(id) ? id : null));
  for (const id of selected) {
    if (next.includes(id)) continue;
    const free = next.indexOf(null);
    if (free !== -1) next[free] = id;
  }
  return next;
}
