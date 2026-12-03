"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Clock } from "lucide-react";

import { formatCountdown, type PicksWindow } from "@/lib/pick-lock";

// One line: "Picks lock in 3 days 4 hours". Re-renders each minute; at zero it refetches what the lock reveals.
export function LockCountdown({ window }: { window: PicksWindow }) {
  const client = useQueryClient();
  const [now, setNow] = useState<Date | null>(null);
  const { season, state, locksAt } = window;

  useEffect(() => {
    setNow(new Date());
    if (state !== "open") return;
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, [state, locksAt]);

  const lockedByClock = state === "open" && now !== null && locksAt !== null && now.getTime() >= new Date(locksAt).getTime();
  useEffect(() => {
    if (!lockedByClock) return;
    for (const key of ["picks", "bracket", "standings"]) client.invalidateQueries({ queryKey: [key, season] });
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
