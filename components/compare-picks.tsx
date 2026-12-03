"use client";
import { useId, useState } from "react";
import { Check, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { getRound } from "@/lib/cfp";
import { gainers, type CompareRow } from "@/lib/compare";
import { type ScoringGame } from "@/lib/scoring";
import { type TeamSummary } from "@/lib/types";
import { TeamLogo } from "@/components/live/team-logo";
import { SectionHeading } from "@/components/page";
import { Button } from "@/components/ui/button";

const ROUND_NAMES = { first: "CFP First Round", quarterfinal: "CFP Quarterfinal", semifinal: "CFP Semifinal", championship: "CFP Championship" } as const;
const pts = (n: number) => `${n} ${n === 1 ? "pt" : "pts"}`;
const games = (n: number) => `${n} ${n === 1 ? "game" : "games"}`;
// One column for the game, one per player; phones and easy mode stack them.
const COLS: Record<number, string> = {
  2: "sm:grid-cols-3 easy:grid-cols-1",
  3: "sm:grid-cols-4 easy:grid-cols-1",
  4: "sm:grid-cols-5 easy:grid-cols-1"
};

export type ComparePlayer = { id: string; name: string; you: boolean };
type Ctx = { players: ComparePlayer[]; gameById: Map<string, ScoringGame>; teamById: Map<string, TeamSummary> };

const listNames = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

export function ComparePicks({
  groups,
  players,
  games: allGames,
  teams
}: {
  groups: { undecided: CompareRow[]; decided: CompareRow[]; agreed: CompareRow[] };
  players: ComparePlayer[];
  games: ScoringGame[];
  teams: TeamSummary[];
}) {
  const ctx: Ctx = { players, gameById: new Map(allGames.map((g) => [g.id, g])), teamById: new Map(teams.map((t) => [t.id, t])) };
  const pair = players.length === 2;
  const differ = pair ? "your picks differ" : "anyone's pick differs";
  const { undecided, decided, agreed } = groups;

  return (
    <div className="flex flex-col gap-8">
      {undecided.length + decided.length === 0 && (
        <p className="max-w-prose text-lg">{pair ? "You picked the same team in every game." : "You all picked the same team in every game."}</p>
      )}
      {undecided.length > 0 && (
        <Group title="Still to play" caption={`${games(undecided.length)} where ${differ}. Most points at stake first.`} rows={undecided} ctx={ctx} />
      )}
      {decided.length > 0 && (
        <Group title="Finished" caption={`${games(decided.length)} where ${differ}. Most points first, with who gained them.`} rows={decided} ctx={ctx} />
      )}
      {agreed.length > 0 && <Agreed rows={agreed} ctx={ctx} all={!pair} />}
    </div>
  );
}

function Group({ title, caption, rows, ctx }: { title: string; caption: string; rows: CompareRow[]; ctx: Ctx }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <SectionHeading id={id}>{title}</SectionHeading>
        <p className="max-w-prose text-muted-foreground">{caption}</p>
      </div>
      <Rows rows={rows} ctx={ctx} />
    </section>
  );
}

function Agreed({ rows, ctx, all }: { rows: CompareRow[]; ctx: Ctx; all: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const listId = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <SectionHeading id={id}>Same picks</SectionHeading>
        <p className="max-w-prose text-muted-foreground">
          {games(rows.length)} where {all ? "you all" : "you both"} picked the same team. These can&apos;t change the gap.
        </p>
      </div>
      <Button type="button" variant="outline" className="tap-target w-fit" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
        {open ? "Hide the same picks" : `Show the ${games(rows.length)}`}
      </Button>
      <div id={listId} hidden={!open}>
        {open && <Rows rows={rows} ctx={ctx} />}
      </div>
    </section>
  );
}

function Rows({ rows, ctx }: { rows: CompareRow[]; ctx: Ctx }) {
  const cols = COLS[ctx.players.length] ?? COLS[4];
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden className={cn("hidden gap-4 px-4 text-sm font-semibold text-muted-foreground sm:grid easy:hidden", cols)}>
        <span>Game</span>
        {ctx.players.map((p) => (
          <span key={p.id} className="truncate">{p.you ? `${p.name} (you)` : p.name}</span>
        ))}
      </div>
      <ul className="divide-y rounded-card border bg-card">
        {rows.map((row) => <Row key={row.gameId} row={row} ctx={ctx} cols={cols} />)}
      </ul>
    </div>
  );
}

function Row({ row, ctx, cols }: { row: CompareRow; ctx: Ctx; cols: string }) {
  const g = ctx.gameById.get(row.gameId);
  const name = g?.cfpSlot != null ? ROUND_NAMES[getRound(g.cfpSlot)] : (g?.name ?? "Game");
  const label = (p: ComparePlayer) => (p.you ? "You" : p.name);
  let status: React.ReactNode;
  if (row.status === "pending") {
    status = row.differs ? (
      <span className="w-fit rounded-pill bg-goldenrod px-2 text-sm font-semibold text-ink">{pts(row.pointValue)} at stake</span>
    ) : (
      <span className="text-sm text-muted-foreground">Still to play, {pts(row.pointValue)}</span>
    );
  } else if (row.differs) {
    const won = ctx.players.filter((p) => gainers(row).includes(p.id)).map(label);
    status = <span className="text-sm font-semibold">{won.length ? `${listNames(won)} gained ${pts(row.pointValue)}` : "Nobody scored"}</span>;
  } else {
    status = <span className="text-sm text-muted-foreground">Final, {pts(row.pointValue)}</span>;
  }

  return (
    <li className={cn("grid gap-3 p-4 sm:items-center sm:gap-4", cols)}>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="font-semibold">{name}</span>
        {status}
      </div>
      {ctx.players.map((p) => (
        <div key={p.id} className="flex min-w-0 items-center justify-between gap-3 sm:justify-start easy:justify-between">
          <span className="text-sm text-muted-foreground sm:sr-only easy:not-sr-only">{p.you ? `${p.name} (you)` : p.name}</span>
          <Pick row={row} playerId={p.id} ctx={ctx} />
        </div>
      ))}
    </li>
  );
}

function Pick({ row, playerId, ctx }: { row: CompareRow; playerId: string; ctx: Ctx }) {
  const id = row.picks[playerId];
  if (!id) return <span className="text-muted-foreground">No pick</span>;
  const team = ctx.teamById.get(id);
  const abbr = team?.abbreviation.trim() || team?.name || "Unknown";
  const final = row.status === "final" && row.winningTeamId !== null;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <TeamLogo url={team?.logoUrl ?? null} abbreviation={abbr} className="size-6" />
      <span className="font-bold" title={team?.name}>
        {abbr}
        {team?.name && team.name !== abbr && <span className="sr-only"> ({team.name})</span>}
      </span>
      {final && row.winningTeamId === id && (
        <span className="flex items-center gap-1 text-sm font-semibold text-turf"><Check aria-hidden className="size-4" />Right</span>
      )}
      {final && row.winningTeamId !== id && (
        <span className="flex items-center gap-1 text-sm font-semibold text-miss"><X aria-hidden className="size-4" />Wrong</span>
      )}
      {row.out.includes(playerId) && (
        <span className="rounded-pill bg-drained px-2 text-sm text-drained-foreground">Out, can&apos;t score</span>
      )}
    </span>
  );
}
