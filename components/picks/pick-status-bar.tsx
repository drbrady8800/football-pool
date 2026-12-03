"use client";

import { Check, Loader2 } from "lucide-react";
import { useId } from "react";

import { LockCountdown } from "@/components/lock-countdown";
import SeasonLink from "@/components/season-link";
import { Button } from "@/components/ui/button";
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
  submittedAt: string | null; // set once the sheet is final
  blocker: string | null; // why Submit is off; null when it can be pressed
  onNext: () => void;
  onSubmit: () => void;
};

export const submittedOn = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

// The one Submit button, used at the top and the bottom of the sheet. Off, it says why.
export function SubmitControl({ blocker, onSubmit }: { blocker: string | null; onSubmit: () => void }) {
  const why = useId();
  return (
    <div className="flex flex-col gap-1">
      <Button type="button" className="min-h-11 w-fit" disabled={blocker !== null} aria-describedby={blocker ? why : undefined} onClick={onSubmit}>
        Submit my picks
      </Button>
      {blocker && <p id={why} className="text-base text-muted-foreground">{blocker}</p>}
    </div>
  );
}

// The lock and draft notes scroll away; the progress card sticks under the header and stays one short
// row so a phone still shows the pick cards. Submit sits right below it (and again at the end of the sheet). Its edges are the page's content edges.
export function PickStatusBar({ label, picked, total, window, status, error, errorId, locked, submittedAt, blocker, onNext, onSubmit }: Props) {
  const share = total === 0 ? 0 : Math.round((picked / total) * 100);
  return (
    <>
      <section aria-label="Pick deadline" className="-mb-2 flex flex-col gap-1">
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
        {locked && !submittedAt && (
          <p role="status" className="text-base font-semibold text-miss">
            You didn&apos;t submit your picks, so you&apos;re not entered this season. Nothing on this sheet counts.
          </p>
        )}
        {!locked && !submittedAt && (
          <p className="text-base">
            <strong>Draft.</strong> You&apos;re not in the pool until you submit. Your picks save as you go.
          </p>
        )}
        {submittedAt && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base">
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-turf px-3 py-0.5 font-semibold text-turf">
              <Check aria-hidden className="size-4" />
              Submitted {submittedOn(submittedAt)}
            </span>
            <span>Your picks are final.</span>
          </p>
        )}
      </section>
      <section
        aria-label="Your progress"
        className="sticky top-(--header-h) z-20 flex flex-col gap-2 rounded-card border bg-card px-4 py-3 lg:top-4"
      >
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display text-xl leading-tight">{label}</p>
          <p aria-live="polite" className="flex min-h-6 shrink-0 items-center gap-1.5 text-base">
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
        {error && (
          <p key={errorId} role="alert" className="text-base text-miss">
            {error}
          </p>
        )}
      </section>
      {!locked && !submittedAt && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <SubmitControl blocker={blocker} onSubmit={onSubmit} />
          {picked < total && (
            <button
              type="button"
              onClick={onNext}
              className="min-h-11 w-fit text-base font-medium text-ink underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring"
            >
              Next game to pick
            </button>
          )}
        </div>
      )}
    </>
  );
}
