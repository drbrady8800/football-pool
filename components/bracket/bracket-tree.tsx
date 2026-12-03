"use client";

import { bracketTreeColumns, roundHeading } from "@/lib/user-bracket";
import { getRound, type CfpSlot } from "@/lib/cfp";
import { BracketCard } from "@/components/bracket/bracket-card";
import type { SeasonBracket } from "@/lib/season-bracket";
import type { BracketCardData } from "@/components/bracket/bracket-view";

// Desktop: four columns, each later game centred between the two that feed it.
export function BracketTree({ bracket, data }: { bracket: SeasonBracket; data: BracketCardData }) {
  const columns = bracketTreeColumns(bracket.slots);
  const bySlot = new Map(bracket.slots.map((s) => [s.slot, s]));
  const span = [1, 1, 2, 4];
  return (
    <div className="hidden lg:block easy:hidden">
    <p className="mb-2 text-sm text-muted-foreground xl:hidden">Scroll sideways to see every round.</p>
    <div role="region" aria-label="Bracket tree" tabIndex={0} className="overflow-x-auto rounded-md pb-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
    <div className="grid min-w-[60rem] grid-cols-4 gap-x-8 easy:grid-cols-1" style={{ gridTemplateRows: "auto repeat(4, minmax(0, 1fr))" }}>
      {columns.map((col, c) => (
        <h2 key={c} className="font-display text-xl font-bold" style={{ gridColumn: c + 1, gridRow: 1 }}>
          {roundHeading(getRound(col[0]))}
        </h2>
      ))}
      {columns.flatMap((col, c) =>
        col.map((slot: CfpSlot, i) => {
          const view = bySlot.get(slot)!;
          const row = 2 + i * span[c];
          return (
            <div key={slot} className="relative flex items-center py-2" style={{ gridColumn: c + 1, gridRow: `${row} / span ${span[c]}` }}>
              <div className="w-full">
                <BracketCard bracket={bracket} view={view} {...data} />
              </div>
              {c > 0 && <span aria-hidden className="absolute -left-4 top-1/2 w-4 border-t-2 border-input" />}
              {c < 3 && <span aria-hidden className="absolute -right-4 top-1/2 w-4 border-t-2 border-input" />}
              {c < 3 && <span aria-hidden className={`absolute -right-4 w-0 border-r-2 border-input ${i % 2 === 0 ? "top-1/2 bottom-0" : "top-0 bottom-1/2"}`} />}
            </div>
          );
        })
      )}
    </div>
    </div>
    </div>
  );
}
