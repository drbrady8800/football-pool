"use client";

import { useEffect, useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { pickSaveMessage } from "@/lib/pick-sheet";

type Props = { score: number | null; locked: boolean; onSave: (score: number) => void; saved: boolean; error: string | null };

export function TiebreakerField({ score, locked, onSave, saved, error }: Props) {
  const id = useId();
  const [text, setText] = useState(score === null ? "" : String(score));
  const [problem, setProblem] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    setText(score === null ? "" : String(score));
  }, [score]);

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

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    const n = Number(trimmed);
    if (!/^\d+$/.test(trimmed) || n > 200) {
      setProblem(pickSaveMessage("bad_score"));
      setJustSaved(false);
      return;
    }
    setProblem(null);
    setJustSaved(true);
    onSave(n);
  }

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-2">
      <h2 id={`${id}-h`} className="font-display text-2xl">{heading}</h2>
      <form onSubmit={submit} noValidate className="flex max-w-sm flex-col gap-2">
        <label htmlFor={`${id}-in`} className="text-base font-medium">Total points in the championship game</label>
        <p id={`${id}-help`} className="text-base text-muted-foreground">Both teams&apos; points added together. It only breaks ties.</p>
        <input
          id={`${id}-in`}
          inputMode="numeric"
          autoComplete="off"
          value={text}
          onChange={(e) => { setText(e.target.value); setJustSaved(false); }}
          aria-describedby={`${id}-help${problem ? ` ${id}-err` : ""}`}
          aria-invalid={problem ? true : undefined}
          className="h-14 w-full rounded-control border border-input bg-card px-3 font-display text-2xl tabular-nums focus-visible:ring-2 focus-visible:ring-ring"
        />
        {!problem && error && <p role="alert" className="text-base text-miss">{error}</p>}
        {problem && <p id={`${id}-err`} role="alert" className="text-base text-miss">{problem}</p>}
        <div className="flex items-center gap-3">
          <Button type="submit" className="min-h-11">Save tiebreaker</Button>
          <span aria-live="polite" className="text-base font-semibold text-turf">{justSaved && saved && !problem ? "Saved" : ""}</span>
        </div>
      </form>
    </section>
  );
}
