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
  const [current, setCurrent] = useState(0);

  const sections = () => Array.from(row.current?.querySelectorAll<HTMLElement>("[data-day]") ?? []);
  const scrollToDay = useCallback((index: number, behavior: ScrollBehavior) => {
    const el = row.current?.querySelectorAll<HTMLElement>("[data-day]")[index];
    if (el && row.current) row.current.scrollTo({ left: el.offsetLeft - row.current.offsetLeft, behavior });
  }, []);

  useEffect(() => {
    if (opened.current || start < 0) return;
    opened.current = true;
    scrollToDay(start, "instant");
    setCurrent(start);
  }, [start, scrollToDay, groups.length]);

  const onScroll = () => {
    const box = row.current;
    if (!box) return;
    const left = box.scrollLeft + 8;
    const list = sections();
    let index = 0;
    list.forEach((el, i) => {
      if (el.offsetLeft - box.offsetLeft <= left) index = i;
    });
    // At the far right the last day may be too short to reach the start edge.
    if (box.scrollLeft + box.clientWidth >= box.scrollWidth - 2) index = Math.max(index, list.length - 1);
    setCurrent(index);
  };

  if (groups.length === 0) return null;
  const move = (step: number) => scrollToDay(Math.min(Math.max(current + step, 0), groups.length - 1), "smooth");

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
        <Button variant="outline" className="tap-target" disabled={current <= 0} onClick={() => move(-1)}>
          <ChevronLeft aria-hidden className="size-4" />
          Earlier games
        </Button>
        <Button variant="outline" className="tap-target" disabled={current >= groups.length - 1} onClick={() => move(1)}>
          Later games
          <ChevronRight aria-hidden className="size-4" />
        </Button>
      </div>
    </section>
  );
}
