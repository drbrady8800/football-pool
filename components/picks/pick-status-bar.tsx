"use client";

import { Check, Loader2 } from "lucide-react";

import { LockCountdown } from "@/components/lock-countdown";
import SeasonLink from "@/components/season-link";
import type { PicksWindow } from "@/lib/pick-lock";

type Props = {
  label: string;
  picked: number;
  total: number;
  window: PicksWindow;
  status: "idle" | "saving" | "saved" | "error";
  error: string | null;
  errorId: number;
  locked: boolean;
  onNext: () => void;
};

// Sticks under the header: how far along, whether the last tap is safe, and how long is left.
export function PickStatusBar({ label, picked, total, window, status, error, errorId, locked, onNext }: Props) {
  const share = total === 0 ? 0 : Math.round((picked / total) * 100);
  return (
    <section
      aria-label="Your progress"
      className="sticky top-14 z-20 -mx-3 flex flex-col gap-2 border-b bg-chalk/95 px-3 py-3 backdrop-blur sm:top-0 sm:-mx-6 sm:px-6"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-2xl leading-none">{label}</p>
        <p aria-live="polite" className="flex min-h-6 items-center gap-1.5 text-base">
          {status === "saving" && (
            <>
              <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              Saving
            </>
          )}
          {status === "saved" && (
            <span className="flex items-center gap-1.5 font-semibold text-turf">
              <Check aria-hidden className="size-4" />
              Saved
            </span>
          )}
          {status === "error" && <span className="font-semibold text-miss">Not saved</span>}
        </p>
      </div>
      {locked ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base">
          <span className="font-semibold">Picks are locked</span>
          <SeasonLink href="/bracket" className="min-h-11 content-center text-ink underline underline-offset-4">
            See everyone&apos;s picks on the bracket
          </SeasonLink>
        </p>
      ) : (
        <LockCountdown window={window} />
      )}
      <div
        role="progressbar"
        aria-label="Picks made"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={picked}
        className="h-1 w-full rounded-full bg-drained"
      >
        <div className="h-full rounded-full bg-ink transition-[width] motion-reduce:transition-none" style={{ width: `${share}%` }} />
      </div>
      {!locked && picked < total && (
        <button
          type="button"
          onClick={onNext}
          className="min-h-11 w-fit text-base font-medium text-ink underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring"
        >
          Next game to pick
        </button>
      )}
      {error && (
        <p key={errorId} role="alert" className="text-base text-miss">
          {error}
        </p>
      )}
    </section>
  );
}
