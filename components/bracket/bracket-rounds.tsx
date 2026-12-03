"use client";

import { useRef, useState } from "react";

import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { BracketCard } from "@/components/bracket/bracket-card";
import type { BracketCardData } from "@/components/bracket/bracket-view";
import type { CfpSlot } from "@/lib/cfp";
import type { SeasonBracket } from "@/lib/season-bracket";
import { bracketTreeColumns, roundHeading } from "@/lib/user-bracket";
import { getRound } from "@/lib/cfp";

// Phones and easy mode: one round at a time, round buttons always work; swiping is an extra.
export function BracketRounds({ bracket, data }: { bracket: SeasonBracket; data: BracketCardData }) {
  const columns = bracketTreeColumns(bracket.slots);
  const bySlot = new Map(bracket.slots.map((s) => [s.slot, s]));
  const firstOpen = columns.findIndex((col) => col.some((s) => !bySlot.get(s)!.game.isComplete));
  const [round, setRound] = useState(firstOpen === -1 ? 3 : firstOpen);
  const start = useRef<number | null>(null);
  const go = (to: number) => setRound(Math.min(3, Math.max(0, to)));
  const headings = columns.map((col) => roundHeading(getRound(col[0])));

  return (
    <div className="flex flex-col gap-4 lg:hidden easy:flex">
      <ToggleGroup
        type="single"
        value={String(round)}
        onValueChange={(v) => v && go(Number(v))}
        variant="outline"
        aria-label="Round"
        className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-4 easy:grid-cols-1"
      >
        {headings.map((h, i) => (
          <ToggleGroupItem key={h} value={String(i)} size="lg" className="min-h-11">{h}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div
        className="flex flex-col gap-3 touch-pan-y"
        onPointerDown={(e) => { start.current = e.clientX; }}
        onPointerUp={(e) => {
          if (start.current !== null && Math.abs(e.clientX - start.current) > 40) go(round + (e.clientX < start.current ? 1 : -1));
          start.current = null;
        }}
      >
        <h2 className="font-display text-2xl font-bold">{headings[round]}</h2>
        <div key={round} className="flex flex-col gap-3 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150">
          {columns[round].map((slot: CfpSlot) => (
            <BracketCard key={slot} bracket={bracket} view={bySlot.get(slot)!} {...data} />
          ))}
        </div>
        {round < 3 && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ArrowRight aria-hidden className="size-4 shrink-0" />Winners go on to the {headings[round + 1]}
          </p>
        )}
      </div>
      <div className="flex justify-between gap-2">
        <Button variant="outline" className="min-h-11" disabled={round === 0} onClick={() => go(round - 1)}>Previous round</Button>
        <Button variant="outline" className="min-h-11" disabled={round === 3} onClick={() => go(round + 1)}>Next round</Button>
      </div>
    </div>
  );
}
