"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Clock } from "lucide-react";

import { formatCountdown, type PicksWindow } from "@/lib/pick-lock";

const KEYS = ["picks", "bracket", "standings", "scoring"];
const MAX_RETRIES = 6;

// One line: "Picks lock in 3 days 4 hours". Ticks each minute, each second in the last minute.
// At zero it refetches what the lock reveals and, while the server still says "open" (client clock
// ahead), retries with a growing pause, at most MAX_RETRIES times.
export function LockCountdown({ window }: { window: PicksWindow }) {
  const client = useQueryClient();
  const [now, setNow] = useState<Date | null>(null);
  const { season, state, locksAt } = window;

  useEffect(() => {
    setNow(new Date());
    if (state !== "open" || locksAt === null) return;
    const at = new Date(locksAt).getTime();
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = new Date();
      setNow(t);
      const left = at - t.getTime();
      if (left <= 0) return;
      timer = setTimeout(tick, left <= 60_000 ? 1000 : Math.min(60_000, left - 59_000));
    };
    tick();
    return () => clearTimeout(timer);
  }, [state, locksAt]);

  const lockedByClock = state === "open" && now !== null && locksAt !== null && now.getTime() >= new Date(locksAt).getTime();
  useEffect(() => {
    if (!lockedByClock) return;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      for (const key of KEYS) client.invalidateQueries({ queryKey: [key, season] });
      if (++attempt <= MAX_RETRIES) timer = setTimeout(refresh, 1000 * 2 ** attempt);
    };
    refresh();
    // Once the window prop says "locked" this effect is cleaned up and the retries stop.
    return () => clearTimeout(timer);
  }, [lockedByClock, client, season]);

  if (state === "none" || locksAt === null) return null;
  const text = state === "locked" ? "Picks are locked" : now === null ? "" : formatCountdown(new Date(locksAt), now);
  return (
    <p role="timer" aria-live="off" className="flex items-center gap-2 text-base tabular-nums text-ink">
      <Clock className="size-4 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </p>
  );
}
