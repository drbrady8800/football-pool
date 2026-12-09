"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { type GameWithTeams } from "@/db/types";
import { Button } from "@/components/ui/button";
import { InfoGameCard } from "@/components/game-card";
import { dayLabel, groupByDay, startDayIndex } from "@/lib/games-strip";
import { type ScoreboardGame } from "@/lib/scoreboard";

// Live scores come from the live strip's data (useScoreboard); the card prints its own "Live" status.
function withLiveScores(game: GameWithTeams, live: ScoreboardGame | undefined): GameWithTeams {
  if (!live || live.status === "upcoming" || live.home.score === null || live.away.score === null) return game;
  return { ...game, homeTeamScore: live.home.score, awayTeamScore: live.away.score };
}

export function GamesStrip({ games, live }: { games: GameWithTeams[]; live?: ScoreboardGame[] }) {
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const liveById = useMemo(() => new Map((live ?? []).map((g) => [g.id, g])), [live]);
  const merged = useMemo(() => games.map((g) => withLiveScores(g, liveById.get(g.id))), [games, liveById]);
  const groups = useMemo(() => groupByDay(merged, timeZone), [merged, timeZone]);
  const now = new Date();
  const start = startDayIndex(groups, now, timeZone);

  const row = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  // Which ends the row is scrolled to; the buttons work from the real scroll position, not a "current day".
  const [edges, setEdges] = useState({ atStart: true, atEnd: false });

  const sections = () => Array.from(row.current?.querySelectorAll<HTMLElement>("[data-day]") ?? []);
  const scrollToDay = useCallback((index: number, behavior: ScrollBehavior) => {
    const el = row.current?.querySelectorAll<HTMLElement>("[data-day]")[index];
    if (el && row.current) row.current.scrollTo({ left: el.offsetLeft - row.current.offsetLeft, behavior });
  }, []);

  useEffect(() => {
    if (opened.current || start < 0) return;
    opened.current = true;
    scrollToDay(start, "instant");
  }, [start, scrollToDay, groups.length]);
  // A row that does not scroll at all (or did not move) still needs its edges measured once.
  useEffect(() => onScroll(), [groups.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = () => {
    const box = row.current;
    if (!box) return;
    const atStart = box.scrollLeft <= 2;
    const atEnd = box.scrollLeft + box.clientWidth >= box.scrollWidth - 2;
    setEdges((prev) => (prev.atStart === atStart && prev.atEnd === atEnd ? prev : { atStart, atEnd }));
  };

  if (groups.length === 0) return null;
  // Earlier: the nearest day that starts left of the view. Later: the nearest day that starts right of
  // its left edge. At the far right the last days all fit on screen, so stepping by "current day"
  // asked for a day already in view and nothing moved.
  const move = (step: -1 | 1) => {
    const box = row.current;
    if (!box) return;
    const starts = sections().map((el) => el.offsetLeft - box.offsetLeft);
    const x = box.scrollLeft;
    const left = step < 0 ? ([...starts].reverse().find((v) => v < x - 4) ?? 0) : (starts.find((v) => v > x + 4) ?? box.scrollWidth);
    box.scrollTo({ left, behavior: "smooth" });
  };

  return (
    <section aria-label="Games by day" className="flex flex-col gap-2">
      <div ref={row} onScroll={onScroll} className="flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-2">
        {groups.map((group) => (
          <section key={group.day} data-day={group.day} aria-label={dayLabel(group.day, now, timeZone)} className="flex shrink-0 snap-start flex-col gap-2">
            <h2 className="font-display text-xl font-bold">{dayLabel(group.day, now, timeZone)}</h2>
            <div className="flex flex-1 gap-2">
              {group.games.map((game) => (
                <div key={game.id} lang="en" className="w-64 shrink-0">
                  <InfoGameCard game={game} className="h-full mb-0 flex flex-col" />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className="flex flex-wrap gap-tap">
        <Button variant="outline" className="tap-target" disabled={edges.atStart} onClick={() => move(-1)}>
          <ChevronLeft aria-hidden className="size-4" />
          Earlier games
        </Button>
        <Button variant="outline" className="tap-target" disabled={edges.atEnd} onClick={() => move(1)}>
          Later games
          <ChevronRight aria-hidden className="size-4" />
        </Button>
      </div>
    </section>
  );
}
