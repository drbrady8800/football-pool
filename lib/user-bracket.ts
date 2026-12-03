import type { BracketSlot, CfpRound, CfpSlot, Entrant } from "@/lib/cfp";
import { CHAMPIONSHIP_SLOT, getRound, resolveMatchups } from "@/lib/cfp";
import { pruneWinners } from "@/lib/reach";

// slot -> picked team (name or id, consistently)
export type SlotWinners = Partial<Record<CfpSlot, string>>;
export type ClearedPick = { slot: CfpSlot; team: string; because: CfpSlot };

export function toIdBracket(bracket: BracketSlot[], idByName: ReadonlyMap<string, string>): BracketSlot[] {
  const id = (e: Entrant): Entrant => {
    if (!("team" in e)) return e;
    const found = idByName.get(e.team);
    if (found === undefined) throw new Error(`No team row for "${e.team}"`);
    return { team: found };
  };
  return bracket.map((s) => ({ ...s, entrants: [id(s.entrants[0]), id(s.entrants[1])] }));
}

const sorted = (bracket: BracketSlot[]) => [...bracket].sort((a, b) => a.slot - b.slot);

// A pick stays only if it is one of its slot's teams and both teams of that slot are known,
// so every kept pick has a known loser.
export function pruneBracket(
  bracket: BracketSlot[],
  winners: SlotWinners
): { winners: SlotWinners; removed: { slot: CfpSlot; team: string }[] } {
  const removedAt = new Map<CfpSlot, string>();
  let current: SlotWinners = winners;
  for (;;) {
    const lenient = pruneWinners(bracket, current).winners as SlotWinners;
    const matchups = resolveMatchups(bracket, lenient);
    const next: SlotWinners = {};
    for (const s of sorted(bracket)) {
      const w = lenient[s.slot];
      if (w === undefined) continue;
      const [a, b] = matchups[s.slot];
      if (a !== null && b !== null) next[s.slot] = w;
    }
    // a slot's own matchup depends on kept feeders only, so a second pass settles any chain
    for (const s of sorted(bracket)) {
      const w = winners[s.slot];
      if (w !== undefined && next[s.slot] === undefined) removedAt.set(s.slot, w);
    }
    const same = Object.keys(next).length === Object.keys(current).length && Object.keys(next).every((k) => next[Number(k) as CfpSlot] === current[Number(k) as CfpSlot]);
    current = next;
    if (same) break;
  }
  const removed = [...removedAt].map(([slot, team]) => ({ slot, team })).sort((a, b) => a.slot - b.slot);
  return { winners: current, removed };
}

export function applyBracketPick(
  bracket: BracketSlot[],
  winners: SlotWinners,
  slot: CfpSlot,
  team: string
): { ok: true; winners: SlotWinners; cleared: ClearedPick[] } | { ok: false; code: "not_ready" | "not_playing" } {
  // Start from a consistent bracket, so a stale pick is never blamed on (or dropped by) this tap.
  winners = pruneBracket(bracket, winners).winners;
  const [a, b] = resolveMatchups(bracket, winners)[slot] ?? [null, null];
  if (a === null || b === null) return { ok: false, code: "not_ready" };
  if (team !== a && team !== b) return { ok: false, code: "not_playing" };
  if (winners[slot] === team) return { ok: true, winners, cleared: [] };
  const pruned = pruneBracket(bracket, { ...winners, [slot]: team });
  return {
    ok: true,
    winners: pruned.winners,
    cleared: pruned.removed.filter((r) => r.slot !== slot).map((r) => ({ slot: r.slot, team: r.team, because: slot }))
  };
}

export function pickedLoser(bracket: BracketSlot[], winners: SlotWinners, slot: CfpSlot): string | null {
  const winner = winners[slot];
  const sides = resolveMatchups(bracket, winners)[slot];
  if (winner === undefined || !sides || sides[0] === null || sides[1] === null) return null;
  if (winner === sides[0]) return sides[1];
  return winner === sides[1] ? sides[0] : null;
}

const feeders = (bracket: BracketSlot[], slot: number): CfpSlot[] =>
  (bracket.find((s) => s.slot === slot)?.entrants ?? []).flatMap((e) => ("winnerOf" in e ? [e.winnerOf] : []));

export function nextSlot(bracket: BracketSlot[], slot: CfpSlot): CfpSlot | null {
  return bracket.find((s) => feeders(bracket, s.slot).includes(slot))?.slot ?? null;
}

export function bracketTreeColumns(bracket: BracketSlot[]): [CfpSlot[], CfpSlot[], CfpSlot[], CfpSlot[]] {
  const final: CfpSlot[] = [CHAMPIONSHIP_SLOT as CfpSlot];
  const semis = feeders(bracket, CHAMPIONSHIP_SLOT);
  const quarters = semis.flatMap((s) => feeders(bracket, s));
  const first = quarters.flatMap((s) => feeders(bracket, s));
  return [first, quarters, semis, final];
}

export function roundLabel(round: CfpRound): string {
  return { first: "First Round", quarterfinal: "Quarterfinal", semifinal: "Semifinal", championship: "Championship" }[round];
}

export function roundHeading(round: CfpRound): string {
  return { first: "First round", quarterfinal: "Quarterfinals", semifinal: "Semifinals", championship: "Championship" }[round];
}

export function clearedPickMessage(cleared: ClearedPick, teamName: string): string {
  return `Your ${roundLabel(getRound(cleared.slot))} pick ${teamName} was removed because you changed your ${roundLabel(getRound(cleared.because))} pick.`;
}
