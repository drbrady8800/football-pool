"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Clock } from "lucide-react";

import { countdownParts, formatCountdown, type PicksWindow } from "@/lib/pick-lock";
import { cn } from "@/lib/utils";

const KEYS = ["picks", "bracket", "standings", "scoring"];
const MAX_RETRIES = 6;

const pad = (n: number) => String(n).padStart(2, "0");

function compactDigits({ days, hours, minutes, seconds }: { days: number; hours: number; minutes: number; seconds: number }): string {
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  if (hours > 0) return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  if (minutes > 0) return `${minutes}m ${pad(seconds)}s`;
  return `${seconds}s`;
}

// The picks-lock clock, ticking every second. "hero": the lock time over four big units (days, hours,
// minutes, seconds), for cards with room. "compact": one line, for bars and tight spots.
// Screen readers get the minute-level sentence from formatCountdown, never the per-second digits.
// At zero it refetches what the lock reveals and, while the server still says "open" (client clock
// ahead), retries with a growing pause, at most MAX_RETRIES times.
export function LockCountdown({ window, size = "compact", className }: { window: PicksWindow; size?: "hero" | "compact"; className?: string }) {
  const client = useQueryClient();
  const [now, setNow] = useState<Date | null>(null);
  const { season, state, locksAt } = window;

  useEffect(() => {
    setNow(new Date());
    if (state !== "open" || locksAt === null) return;
    const at = new Date(locksAt).getTime();
    let timer: ReturnType<typeof setTimeout>;
    // Wake just after each whole second before the lock, so the seconds digit never skips or lags.
    const tick = () => {
      const t = new Date();
      setNow(t);
      const left = at - t.getTime();
      if (left <= 0) return;
      timer = setTimeout(tick, (left % 1000 || 1000) + 15);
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
  const lockAt = new Date(locksAt);
  const locked = state === "locked" || lockedByClock;
  // Until mounted (server render, first client render) the digits are dashes, so nothing mismatches.
  const parts = now === null ? null : countdownParts(lockAt, now);
  const spoken = locked ? "Picks are locked" : now === null ? "" : formatCountdown(lockAt, now);

  if (size === "compact") {
    // Leading zero units drop off ("4h 17m 09s", "9s"); before mount the dashes hold the widest shape.
    const digits = parts === null ? "--d --h --m --s" : compactDigits(parts);
    return (
      <p role="timer" aria-live="off" className={cn("flex flex-wrap items-center gap-x-2 text-base text-ink", className)}>
        <Clock className="size-4 shrink-0" aria-hidden="true" />
        {locked ? (
          <span className="font-semibold">Picks are locked</span>
        ) : (
          <span aria-hidden="true">
            Picks lock in <span className="font-semibold tabular-nums">{digits}</span>
          </span>
        )}
        {!locked && <span className="sr-only">{spoken}</span>}
      </p>
    );
  }

  if (locked) {
    return (
      <p role="timer" aria-live="off" className={cn("flex items-center gap-2 text-lg font-semibold text-ink", className)}>
        <Clock className="size-5 shrink-0" aria-hidden="true" />
        Picks are locked
      </p>
    );
  }

  const units = [
    { value: parts?.days, label: parts?.days === 1 ? "day" : "days", digits: (n: number) => String(n) },
    { value: parts?.hours, label: parts?.hours === 1 ? "hour" : "hours", digits: pad },
    { value: parts?.minutes, label: "min", digits: pad },
    { value: parts?.seconds, label: "sec", digits: pad }
  ];
  return (
    <div role="timer" aria-live="off" className={cn("flex w-full max-w-lg flex-col gap-2", className)}>
      <p className="flex items-center gap-2 text-base font-medium text-ink">
        <Clock className="size-4 shrink-0" aria-hidden="true" />
        {/* The date only after mount: the server doesn't know the visitor's time zone. */}
        {/* Before mount an invisible stand-in of the same shape holds the line, so the card doesn't reflow. */}
        <span>
          Picks lock{" "}
          {now === null ? <span className="invisible">Wed, Sep 30 at{"\u00a0"}12:30{"\u00a0"}PM</span> : format(lockAt, "EEE, MMM d 'at'\u00a0h:mm\u00a0a")}
        </span>
      </p>
      {/* One readout, so it stays one row in easy mode too (flex, not a grid of cards). */}
      <div aria-hidden="true" className="flex divide-x divide-line rounded-control bg-chalk py-3">
        {units.map(({ value, label, digits }, i) => (
          <div key={i} className="flex min-w-0 flex-1 basis-0 flex-col items-center gap-1 px-1">
            <span
              className={cn(
                "clock-digits font-display",
                (parts?.days ?? 0) >= 100 && "clock-digits-long",
                value === undefined ? "text-muted-foreground" : i === 3 ? "text-pen" : "text-ink"
              )}
            >
              {value === undefined ? "--" : digits(value)}
            </span>
            <span className="text-sm text-muted-foreground">{value === undefined ? " " : label}</span>
          </div>
        ))}
      </div>
      <span className="sr-only">{spoken}</span>
    </div>
  );
}
