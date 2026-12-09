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
import { Sticker, SeedSticker } from "@/components/ui/sticker";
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

type Line = { key: string; winner: Team | null; loser: Team | null; seeds?: Record<string, number> }; // seeds: playoff rows only

// One pick: the winner up front with its logo, the beaten team trailing small and quiet.
// Rows share the list's two columns (subgrid), so every "over" lines up down the list.
function PickRow({ winner, loser, seeds }: Omit<Line, "key">) {
  const winnerSeed = winner && seeds?.[winner.id];
  const loserSeed = loser && seeds?.[loser.id];
  if (!winner) return <li className="col-span-2 py-2 italic text-muted-foreground">No pick</li>;
  return (
    <li className="col-span-2 grid grid-cols-subgrid items-center gap-x-3 py-2">
      <span className="flex min-w-0 items-center gap-2">
        <TeamLogo url={winner.logoUrl ?? null} abbreviation={winner.abbreviation ?? "TBD"} />
        <strong className="min-w-0 [overflow-wrap:anywhere]">{winner.name}</strong>
        {winnerSeed ? <SeedSticker seed={winnerSeed} className="shrink-0" /> : null}
      </span>
      {loser && (
        <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
          over
          <TeamLogo url={loser.logoUrl ?? null} abbreviation={loser.abbreviation ?? "TBD"} className="size-6 shrink-0 opacity-70 [&_img]:size-4" />
          <span className="min-w-0">{loser.name}</span>
          {loserSeed ? <SeedSticker seed={loserSeed} className="size-5 shrink-0" /> : null}
        </span>
      )}
    </li>
  );
}

// The scroll area is one two-column grid; sections and lists pass it down so columns match across rounds.
const SECTION = "col-span-2 grid grid-cols-subgrid";
const LIST = "col-span-2 grid grid-cols-subgrid divide-y";

function Heading({ sticker, children }: { sticker: "star" | "bowl"; children: string }) {
  return (
    <h3 className="col-span-2 flex items-center gap-2 font-display text-lg">
      <Sticker variant={sticker} size="sm" />
      {children}
    </h3>
  );
}

// The one loud moment: the champion's logo as a die-cut sticker with a trophy stuck on its corner.
function ChampionBanner({ team, over, score, seed }: { team: Team | undefined; over: Team | undefined; score: number | null; seed?: number }) {
  return (
    <div className="col-span-2 flex flex-col rounded-card border border-goldenrod bg-goldenrod/15">
      {team && (
        <div className="flex items-center gap-4 p-4">
          <span className="relative shrink-0">
            <TeamLogo
              url={team.logoUrl ?? null}
              abbreviation={team.abbreviation ?? "TBD"}
              className="size-16 -rotate-6 border-4 border-paper shadow-[0_2px_0_rgb(17_24_39/0.25)] [&_img]:size-11"
            />
            <Sticker variant="trophy" className="absolute -right-3 -top-3" />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="text-sm text-muted-foreground">Your champion</span>
            <strong className="font-display text-2xl leading-tight [overflow-wrap:anywhere]">{team.name}{seed ? <> <SeedSticker seed={seed} className="align-middle" /></> : null}</strong>
            {over && <span className="text-sm text-muted-foreground">over {over.name} in the title game</span>}
          </div>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-3 border-t border-goldenrod/60 rounded-b-card bg-paper/60 px-4 py-2">
        <span className="text-sm">Tiebreaker: title game points</span>
        <strong className="font-display text-2xl tabular-nums">{score ?? "-"}</strong>
      </div>
    </div>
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
  const finalist = bracket && championTeam ? bracket.teams[pickedLoser(bracket.slots, winners, 11) ?? ""] : undefined;
  // The banner shows the title game, so it isn't listed again as a round.
  const listed = championTeam ? rounds.filter((r) => !r.lines.some((l) => l.key === champion!.game.id)) : rounds;

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto]">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Submit your picks?</DialogTitle>
          <DialogDescription className="text-base font-bold text-ink">Picks are final once you submit.</DialogDescription>
        </DialogHeader>
        <div className="-mx-6 grid min-h-0 grid-cols-[minmax(0,1fr)_fit-content(50%)] auto-rows-max content-start gap-x-3 gap-y-5 overflow-y-auto border-y px-6 py-4 text-base">
          {(championTeam || score !== null) && <ChampionBanner team={championTeam} over={finalist} score={score} seed={championTeam ? bracket?.seeds[championTeam.id] : undefined} />}
          {listed.map((r) => (
            <section key={r.heading} aria-label={r.heading} className={SECTION}>
              <Heading sticker="star">{r.heading}</Heading>
              <ul className={LIST}>
                {r.lines.map(({ key, ...l }) => <PickRow key={key} {...l} seeds={bracket?.seeds} />)}
              </ul>
            </section>
          ))}
          <section aria-label="Bowl games" className={SECTION}>
            <Heading sticker="bowl">Bowl games</Heading>
            <ul className={LIST}>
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
