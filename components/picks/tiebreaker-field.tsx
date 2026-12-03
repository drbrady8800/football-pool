"use client";

import { Check, Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { pickSaveMessage } from "@/lib/pick-sheet";

export type TiebreakerState = { problem: boolean; blank: boolean; failed: boolean; saving: boolean };

type Props = {
  score: number | null;
  locked: boolean; // read-only: the picks are locked or already submitted
  onSave: (score: number) => void;
  status: "idle" | "saving" | "saved" | "error";
  scoreSaving: boolean; // the last save was this field's
  error: string | null;
  onState: (state: TiebreakerState) => void;
};

const SAVE_AFTER_MS = 600;

// Saves to the draft as you type (after a short pause, and when you leave the field); there is no
// save button. A value that is not a whole number from 0 to 200 shows a message and blocks Submit.
// A save that fails is not retried by itself: it is tried again when you leave the field or edit.
export function TiebreakerField({ score, locked, onSave, status, scoreSaving, error, onState }: Props) {
  const id = useId();
  const [text, setText] = useState(score === null ? "" : String(score));
  const [touched, setTouched] = useState(false);
  const [failedFor, setFailedFor] = useState<number | null>(null);
  const edited = useRef(false);
  const attempted = useRef<number | null>(null); // the value last sent; sent once until it changes
  const saveRef = useRef(onSave);
  saveRef.current = onSave;

  // the server's value fills the field until the person types; after that their text is theirs
  useEffect(() => {
    if (!edited.current) setText(score === null ? "" : String(score));
  }, [score]);

  const trimmed = text.trim();
  const n = Number(trimmed);
  const valid = /^\d+$/.test(trimmed) && n <= 200;
  const problem = touched && trimmed !== "" && !valid ? pickSaveMessage("bad_score") : null;
  const unsaved = !locked && trimmed !== "" && valid && n !== score;
  const failed = unsaved && failedFor === n;

  // remember a save of ours that came back with an error, so it is not sent again on its own
  useEffect(() => {
    if (status === "error" && scoreSaving && attempted.current !== null) setFailedFor(attempted.current);
  }, [status, scoreSaving]);

  useEffect(() => {
    onState({ problem: trimmed !== "" && !valid, blank: trimmed === "", failed, saving: unsaved && !failed });
  }, [trimmed, valid, unsaved, failed, onState]);

  useEffect(() => {
    if (locked || !unsaved || attempted.current === n) return;
    const timer = setTimeout(() => {
      attempted.current = n;
      saveRef.current(n);
    }, SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [locked, unsaved, n]);

  const heading = "Tiebreaker";
  if (locked) {
    return (
      <section aria-labelledby={`${id}-h`} className="flex flex-col gap-1">
        <h2 id={`${id}-h`} className="font-display text-2xl">{heading}</h2>
        <p className="text-base">
          Total points in the championship game: <strong>{score === null ? "No guess" : score}</strong>
        </p>
      </section>
    );
  }

  // leaving the field saves now, unless that value is already on its way; after a failure it retries
  const flush = () => {
    setTouched(true);
    if (unsaved && (attempted.current !== n || failed)) {
      attempted.current = n;
      setFailedFor(null);
      saveRef.current(n);
    }
  };

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-2">
      <h2 id={`${id}-h`} className="font-display text-2xl">{heading}</h2>
      <div className="flex max-w-sm flex-col gap-2">
        <label htmlFor={`${id}-in`} className="text-base font-medium">Total points in the championship game</label>
        <p id={`${id}-help`} className="text-base text-muted-foreground">Both teams&apos; points added together. It only breaks ties. It saves as you type.</p>
        <input
          id={`${id}-in`}
          inputMode="numeric"
          autoComplete="off"
          value={text}
          onChange={(e) => { edited.current = true; attempted.current = null; setFailedFor(null); setText(e.target.value); }}
          onBlur={flush}
          aria-describedby={`${id}-help${problem ? ` ${id}-err` : ""}`}
          aria-invalid={problem ? true : undefined}
          className="h-14 w-full rounded-control border border-input bg-card px-3 font-display text-2xl tabular-nums focus-visible:ring-2 focus-visible:ring-ring"
        />
        {failed && !problem && (
          <p role="alert" className="text-base text-miss">{error && scoreSaving ? error : "Not saved."} Tap outside the box to try again.</p>
        )}
        {problem && <p id={`${id}-err`} role="alert" className="text-base text-miss">{problem}</p>}
        <p aria-live="polite" className="flex min-h-6 items-center gap-1.5 text-base">
          {unsaved && !failed && !problem && (
            <>
              <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              Saving
            </>
          )}
          {!unsaved && scoreSaving && status === "saved" && !problem && (
            <span className="flex items-center gap-1.5 font-semibold text-turf">
              <Check aria-hidden className="size-4" />
              Saved
            </span>
          )}
        </p>
      </div>
    </section>
  );
}
