"use client";
import { useId } from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { HiddenMark } from "@/components/hidden-mark";
import { formatOrdinal } from "@/lib/scoring";
import { type ProjectedRow } from "@/lib/scoreboard";

function Move({ move }: { move: number }) {
  if (move > 0) return <span className="flex items-center gap-1 font-bold text-turf"><ArrowUp aria-hidden className="size-4" />Up {move}</span>;
  if (move < 0) return <span className="flex items-center gap-1 font-bold text-miss"><ArrowDown aria-hidden className="size-4" />Down {-move}</span>;
  return <span className="flex items-center gap-1 font-bold text-muted-foreground"><Minus aria-hidden className="size-4" />Same</span>;
}

export function IfEndsNow({ rows, playerId, open, onToggle }: { rows: ProjectedRow[]; playerId: string | null; open: boolean; onToggle: () => void }) {
  const id = useId();
  const sorted = [...rows].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  const shown = sorted.slice(0, 5);
  const mine = playerId ? sorted.find((r) => r.userId === playerId) : undefined;
  if (mine && !shown.includes(mine)) shown.push(mine);
  return (
    <div className="flex flex-col gap-2">
      <Button variant="link" size="compact" className="self-start" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        If games ended now
      </Button>
      {open && (
        <div id={id} className="flex flex-col gap-2 text-sm">
          <p>If every live game ended with the current score.</p>
          <ul className="flex max-w-md flex-col divide-y rounded-card border bg-card">
            {shown.map((r) => (
              <li key={r.userId} className="flex items-center gap-3 px-3 py-2">
                <span className="w-10 font-display text-lg font-bold tabular-nums">{r.tied ? "T-" : ""}{formatOrdinal(r.rank)}</span>
                <span className="flex min-w-0 flex-1 items-center gap-2 font-medium"><span className="truncate">{r.name}{r.userId === playerId && " (you)"}</span>{r.isHidden && <HiddenMark />}</span>
                <span className="tabular-nums">{r.points} {r.points === 1 ? "pt" : "pts"}</span>
                <span className="w-20 text-right text-sm"><Move move={r.move} /></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
