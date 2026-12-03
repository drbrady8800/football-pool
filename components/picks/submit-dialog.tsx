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
import type { GameWithTeams } from "@/db/types";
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

// The last look before a sheet becomes final: every pick in one list, and the warning.
export function SubmitDialog({ open, onOpenChange, onConfirm, submitting, error, missing, bowls, bracket, picks, score }: Props) {
  const winnerOf = useMemo(() => new Map(picks.map((p) => [p.gameId, p.winningTeamId])), [picks]);
  const bowlLines = bowls.map((g) => {
    const id = winnerOf.get(g.id);
    const team = [g.homeTeam, g.awayTeam].find((t) => t?.id === id);
    return { key: g.id, game: `${g.homeTeam?.name ?? "TBD"} vs ${g.awayTeam?.name ?? "TBD"}`, pick: team?.name ?? "No pick" };
  });
  const winners = bracket ? playerBracket(bracket, picks) : {};
  const rounds = bracket
    ? bracketTreeColumns(bracket.slots).map((column) => ({
        heading: roundHeading(getRound(column[0])),
        lines: column.map((slot) => {
          const view = bracket.slots.find((s) => s.slot === slot)!;
          const id = winnerOf.get(view.game.id);
          const loser = pickedLoser(bracket.slots, winners, slot);
          return {
            key: view.game.id,
            game: loser ? `beats ${bracket.teams[loser]?.name ?? "TBD"}` : "No pick",
            pick: (id && bracket.teams[id]?.name) || "No pick",
          };
        })
      }))
    : [];
  const champion = bracket ? bracket.slots.find((s) => s.slot === 11) : undefined;
  const championName = champion ? bracket!.teams[winnerOf.get(champion.game.id) ?? ""]?.name : undefined;

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto]">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Submit your picks?</DialogTitle>
          <DialogDescription className="text-base text-ink">
            <strong>You can&apos;t change your picks after this.</strong> Check the list below. Once you submit, your sheet is final.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto pr-1 text-base">
          {championName && <p>Your champion: <strong>{championName}</strong></p>}
          <p>Tiebreaker, total points in the championship game: <strong>{score}</strong></p>
          {rounds.map((r) => (
            <section key={r.heading} aria-label={r.heading}>
              <h3 className="font-display text-lg">{r.heading}</h3>
              <ul className="divide-y">
                {r.lines.map((l) => (
                  <li key={l.key} className="flex flex-wrap justify-between gap-x-3 py-1"><strong>{l.pick}</strong><span>{l.game}</span></li>
                ))}
              </ul>
            </section>
          ))}
          <section aria-label="Bowl games">
            <h3 className="font-display text-lg">Bowl games</h3>
            <ul className="divide-y">
              {bowlLines.map((l) => (
                <li key={l.key} className="flex flex-wrap justify-between gap-x-3 py-1"><span>{l.game}</span><strong>{l.pick}</strong></li>
              ))}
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
