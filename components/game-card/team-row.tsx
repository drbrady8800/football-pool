import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import { type Team } from "@/db/types";
import { TeamLogo } from "./team-logo";

export type RowFill = "team" | "win" | "loss" | "drained" | null;

// Old gradient look: color solid at the edge, fading out. Washes are light, so ink text stays AA.
const fade = (c: string) => `linear-gradient(90deg, ${c} 0%, ${c} 30%, transparent 85%)`;
type RowTeam = Pick<Team, "name" | "abbreviation" | "primaryColor" | "logoUrl">;

type TeamRowProps = {
  team: RowTeam;
  score: number | null;
  fill: RowFill;
  isPick?: boolean;
  lost?: boolean; // finished and not the winner
  onSelect?: () => void; // makes the row a button
  selected?: boolean;
  disabled?: boolean;
};

export function TeamRow({ team, score, fill, isPick, lost, onSelect, selected, disabled }: TeamRowProps) {
  const abbreviation = team.abbreviation.trim() || team.name;
  const wash = { win: "var(--win-wash)", loss: "var(--loss-wash)", team: `color-mix(in srgb, ${team.primaryColor} 25%, transparent)` };
  const style =
    fill === "team" || fill === "win" || fill === "loss"
      ? { backgroundImage: fade(wash[fill]), ...(fill === "team" ? { borderLeftColor: team.primaryColor } : undefined) }
      : fill === null
        ? { borderLeftColor: team.primaryColor }
        : undefined;
  const className = cn(
    "flex min-h-11 w-full items-center gap-2 rounded-md border border-l-4 px-2 text-left text-card-foreground",
    fill === "win" && "border-l-turf",
    fill === "loss" && "border-l-miss",
    fill === "drained" ? "border-l-line-strong bg-drained text-drained-foreground" : "bg-card",
    lost ? "font-normal" : "font-bold"
  );
  const content = (
    <>
      <TeamLogo url={team.logoUrl} abbreviation={abbreviation} className={fill === "drained" ? "grayscale" : undefined} />
      <span className="min-w-0 flex-1 font-display text-xl leading-none">
        {isPick && <span className="sr-only">Pick: </span>}
        <span className="sr-only">{team.name}</span>
        <span aria-hidden className={cn("@2xs:hidden", fill === "drained" && "line-through")}>{abbreviation}</span>
        <span aria-hidden className={cn("hidden truncate @2xs:block", fill === "drained" && "line-through")}>{team.name}</span>
      </span>
      {selected && <Check aria-hidden className="size-5 shrink-0" />}
      {score !== null && <span className="shrink-0 text-right font-display text-xl tabular-nums">{score}</span>}
    </>
  );
  if (!onSelect) return <div className={className} style={style}>{content}</div>;
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(className, "focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed")}
      style={style}
    >
      {content}
    </button>
  );
}
