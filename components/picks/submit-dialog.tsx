"use client";

import { Loader2 } from "lucide-react";
import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { TeamLogo } from "@/components/live/team-logo";
import type { GameWithTeams, Team } from "@/db/types";
import type { BracketResult } from "@/lib/api/bracket";
import { getRound } from "@/lib/cfp";
import { describeMissing, type SheetMissing, type StoredPick } from "@/lib/pick-sheet";
import { playerBracket } from "@/lib/season-bracket";
import { bracketTreeColumns, pickedLoser, roundHeading } from "@/lib/user-bracket";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  submitting: boolean;
  error: string | null;
  missing: SheetMissing | null; // the server's list when it refused an unfinished sheet
  bowls: GameWithTeams[];
  bracket: NonNullable<BracketResult["bracket"]> | null;
  picks: StoredPick[];
  score: number | null;
};

type Line = { key: string; winner: Team | null; loser: Team | null };

// One pick: the winner up front with its logo, the beaten team trailing small and quiet.
function PickRow({ winner, loser }: Omit<Line, "key">) {
  if (!winner) return <li className="py-2 italic text-muted-foreground">No pick</li>;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <span className="flex min-w-0 flex-1 basis-40 items-center gap-2">
        <TeamLogo url={winner.logoUrl ?? null} abbreviation={winner.abbreviation ?? "TBD"} />
        <strong className="min-w-0 [overflow-wrap:anywhere]">{winner.name}</strong>
      </span>
      {loser && (
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          over
          <TeamLogo url={loser.logoUrl ?? null} abbreviation={loser.abbreviation ?? "TBD"} className="size-6 opacity-70 [&_img]:size-4" />
          <span className="[overflow-wrap:anywhere]">{loser.name}</span>
        </span>
      )}
    </li>
  );
}

// The last look before a sheet becomes final: every pick in one list, and the warning.
export function SubmitDialog({ open, onOpenChange, onConfirm, submitting, error, missing, bowls, bracket, picks, score }: Props) {
  const winnerOf = useMemo(() => new Map(picks.map((p) => [p.gameId, p.winningTeamId])), [picks]);
  const bowlLines: Line[] = bowls.map((g) => {
    const id = winnerOf.get(g.id);
    const winner = [g.homeTeam, g.awayTeam].find((t) => t?.id === id) ?? null;
    const loser = winner ? ([g.homeTeam, g.awayTeam].find((t) => t && t.id !== id) ?? null) : null;
    return { key: g.id, winner, loser };
  });
  const winners = bracket ? playerBracket(bracket, picks) : {};
  const rounds = bracket
    ? bracketTreeColumns(bracket.slots).map((column) => ({
        heading: roundHeading(getRound(column[0])),
        lines: column.map((slot): Line => {
          const view = bracket.slots.find((s) => s.slot === slot)!;
          const id = winnerOf.get(view.game.id);
          const loser = pickedLoser(bracket.slots, winners, slot);
          return {
            key: view.game.id,
            winner: (id && bracket.teams[id]) || null,
            loser: (loser && bracket.teams[loser]) || null
          };
        })
      }))
    : [];
  const champion = bracket ? bracket.slots.find((s) => s.slot === 11) : undefined;
  const championTeam = champion ? bracket!.teams[winnerOf.get(champion.game.id) ?? ""] : undefined;

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto]">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Submit your picks?</DialogTitle>
          <DialogDescription className="text-base font-bold text-ink">Picks are final once you submit.</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-col gap-5 overflow-y-auto pr-1 text-base">
          {(championTeam || score !== null) && (
            <div className="flex items-center gap-4 rounded-card border bg-secondary p-4">
              {championTeam && (
                <TeamLogo url={championTeam.logoUrl ?? null} abbreviation={championTeam.abbreviation ?? "TBD"} className="size-14 [&_img]:size-10" />
              )}
              <div className="flex min-w-0 flex-col">
                {championTeam && (
                  <>
                    <span className="text-sm text-muted-foreground">Champion</span>
                    <strong className="font-display text-xl [overflow-wrap:anywhere]">{championTeam.name}</strong>
                  </>
                )}
                <span className="text-sm">Tiebreaker: <strong className="text-base tabular-nums">{score ?? "-"}</strong> points in the title game</span>
              </div>
            </div>
          )}
          {rounds.map((r) => (
            <section key={r.heading} aria-label={r.heading}>
              <h3 className="font-display text-lg">{r.heading}</h3>
              <ul className="divide-y">
                {r.lines.map(({ key, ...l }) => <PickRow key={key} {...l} />)}
              </ul>
            </section>
          ))}
          <section aria-label="Bowl games">
            <h3 className="font-display text-lg">Bowl games</h3>
            <ul className="divide-y">
              {bowlLines.map(({ key, ...l }) => <PickRow key={key} {...l} />)}
            </ul>
          </section>
        </div>
        {error && (
          <p role="alert" className="text-base text-miss">
            {error}{missing ? ` ${describeMissing(missing)}` : ""}
          </p>
        )}
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" className="min-h-11" disabled={submitting} onClick={() => onOpenChange(false)}>
            Keep editing
          </Button>
          <Button type="button" className="min-h-11" disabled={submitting} onClick={onConfirm}>
            {submitting && <Loader2 aria-hidden className="mr-2 size-4 animate-spin motion-reduce:animate-none" />}
            {submitting ? "Submitting" : "Submit my picks"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
