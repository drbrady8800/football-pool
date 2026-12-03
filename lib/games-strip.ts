import { displayStatus } from "@/lib/live";

export type DayGroup<G> = { day: string; games: G[] }; // day = yyyy-MM-dd in timeZone
type Dated = { gameDate: Date | string };

function dayKey(date: Date | string, timeZone: string): string {
  // en-CA formats as yyyy-MM-dd
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(date));
}
const time = (g: Dated) => new Date(g.gameDate).getTime();

export function groupByDay<G extends { id: string; gameDate: Date | string }>(games: G[], timeZone: string): DayGroup<G>[] {
  const byDay = new Map<string, G[]>();
  for (const g of games) {
    const key = dayKey(g.gameDate, timeZone);
    byDay.set(key, [...(byDay.get(key) ?? []), g]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, list]) => ({ day, games: list.toSorted((a, b) => time(a) - time(b) || a.id.localeCompare(b.id)) }));
}

// Day to open on: a game in progress, else today, else the next day with games, else the last.
export function startDayIndex(groups: DayGroup<{ gameDate: Date | string; isComplete: boolean }>[], now: Date, timeZone: string): number {
  if (groups.length === 0) return -1;
  const started = groups
    .flatMap((g, i) => g.games.filter((x) => !x.isComplete && displayStatus(x, now) === "live").map((x) => ({ i, t: time(x) })))
    .sort((a, b) => a.t - b.t)[0];
  if (started) return started.i;
  const today = dayKey(now, timeZone);
  const todayIndex = groups.findIndex((g) => g.day === today);
  if (todayIndex >= 0) return todayIndex;
  const next = groups.findIndex((g) => g.day > today);
  return next >= 0 ? next : groups.length - 1;
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function dayLabel(day: string, now: Date, timeZone: string): string {
  const today = dayKey(now, timeZone);
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  if (day === addDays(today, -1)) return "Yesterday";
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(`${day}T12:00:00Z`));
}
