import type { BracketSlot, CfpSlot, Entrant } from "@/lib/cfp";
import { resolveMatchups } from "@/lib/cfp";

// slot -> teams that can still be on each side
export type PossibleEntrants = Record<number, [string[], string[]]>;
export type ReachContext = { eliminatedTeamIds: string[]; possible: PossibleEntrants | null };
export type PickReach = "possible" | "winner-out" | "opponent-out";

export function toTeamBracket(
  bracket: BracketSlot[],
  idByName: Record<string, string>
): { bracket: BracketSlot[] | null; missing: string[] } {
  const missing: string[] = [];
  const mapped = bracket.map((s) => ({
    ...s,
    entrants: s.entrants.map((e) => {
      if (!("team" in e)) return e;
      const id = idByName[e.team];
      if (id === undefined) {
        if (!missing.includes(e.team)) missing.push(e.team);
        return e;
      }
      return { team: id };
    }) as [Entrant, Entrant]
  }));
  return missing.length > 0 ? { bracket: null, missing } : { bracket: mapped, missing };
}

export function actualSlotWinners(
  games: { cfpSlot: number | null; isComplete: boolean; winningTeamId: string | null }[]
): Partial<Record<number, string>> {
  const out: Partial<Record<number, string>> = {};
  for (const g of games) {
    if (g.cfpSlot !== null && g.isComplete && g.winningTeamId !== null) out[g.cfpSlot] = g.winningTeamId;
  }
  return out;
}

export function possibleEntrants(
  bracket: BracketSlot[],
  winners: Partial<Record<number, string>>
): PossibleEntrants {
  const slots = new Map<number, BracketSlot>(bracket.map((s) => [s.slot, s]));
  const memo = new Map<number, [string[], string[]]>();
  const side = (e: Entrant): string[] => {
    if ("team" in e) return [e.team];
    const known = winners[e.winnerOf];
    if (known !== undefined) return [known];
    const feeder = sides(e.winnerOf);
    return feeder ? [...feeder[0], ...feeder[1]] : [];
  };
  const sides = (slot: number): [string[], string[]] | null => {
    const cached = memo.get(slot);
    if (cached) return cached;
    const s = slots.get(slot);
    if (!s) return null;
    const result: [string[], string[]] = [side(s.entrants[0]), side(s.entrants[1])];
    memo.set(slot, result);
    return result;
  };
  const out: PossibleEntrants = {};
  for (const s of bracket) out[s.slot] = sides(s.slot)!;
  return out;
}

export function canWinSlot(ctx: ReachContext, teamId: string, slot: number): boolean {
  if (ctx.possible) {
    const sides = ctx.possible[slot];
    return !!sides && (sides[0].includes(teamId) || sides[1].includes(teamId));
  }
  return !ctx.eliminatedTeamIds.includes(teamId);
}

export function pickReach(ctx: ReachContext, slot: number, winnerId: string, loserId: string): PickReach {
  if (!canWinSlot(ctx, winnerId, slot)) return "winner-out";
  if (ctx.possible) {
    const sides = ctx.possible[slot];
    const winnerSide = sides[0].includes(winnerId) ? 0 : 1;
    if (!sides[winnerSide === 0 ? 1 : 0].includes(loserId)) return "opponent-out";
    return "possible";
  }
  return ctx.eliminatedTeamIds.includes(loserId) ? "opponent-out" : "possible";
}

export function pruneWinners(
  bracket: BracketSlot[],
  winners: Partial<Record<number, string>>
): { winners: Partial<Record<number, string>>; dropped: number[] } {
  const kept: Partial<Record<number, string>> = {};
  const dropped: number[] = [];
  for (const s of [...bracket].sort((a, b) => a.slot - b.slot)) {
    const w = winners[s.slot];
    if (w === undefined) continue;
    const sides = resolveMatchups(bracket, kept)[s.slot as CfpSlot];
    if (sides.some((t) => t !== null && t === w)) kept[s.slot] = w;
    else dropped.push(s.slot);
  }
  return { winners: kept, dropped };
}
