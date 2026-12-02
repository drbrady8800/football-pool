export type CfpSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
export type CfpRound = "first" | "quarterfinal" | "semifinal" | "championship";
export type Entrant = { team: string } | { winnerOf: CfpSlot };
export type BracketSlot = { slot: CfpSlot; name: string; kickoff: string; entrants: [Entrant, Entrant] };
export type SeasonConfig = { season: number; closed: boolean; teams: string[]; bracket: BracketSlot[] | null };

export const CHAMPIONSHIP_SLOT = 11;

export function getRound(slot: number): CfpRound {
  if (slot <= 4) return "first";
  if (slot <= 8) return "quarterfinal";
  if (slot <= 10) return "semifinal";
  return "championship";
}

const POINTS: Record<CfpRound, number> = { first: 1, quarterfinal: 2, semifinal: 3, championship: 4 };

export function getSlotPointValue(slot: number | null): number {
  return slot === null ? 1 : POINTS[getRound(slot)];
}

const bySlot = (bracket: BracketSlot[]) => new Map<number, BracketSlot>(bracket.map((s) => [s.slot, s]));

export function getByeTeams(bracket: BracketSlot[]): string[] {
  return bracket
    .filter((s) => getRound(s.slot) === "quarterfinal")
    .sort((a, b) => a.slot - b.slot)
    .flatMap((s) => s.entrants.flatMap((e) => ("team" in e ? [e.team] : [])));
}

function reachable(slots: Map<number, BracketSlot>, entrant: Entrant, seen = new Set<number>()): Set<string> {
  if ("team" in entrant) return new Set([entrant.team]);
  const feeder = slots.get(entrant.winnerOf);
  if (!feeder || seen.has(feeder.slot)) return new Set();
  seen.add(feeder.slot);
  return new Set(feeder.entrants.flatMap((e) => [...reachable(slots, e, seen)]));
}

export function slotForMatchup(bracket: BracketSlot[], a: string, b: string): CfpSlot | null {
  if (a === b) return null;
  const slots = bySlot(bracket);
  for (const s of [...bracket].sort((x, y) => x.slot - y.slot)) {
    const left = reachable(slots, s.entrants[0]);
    const right = reachable(slots, s.entrants[1]);
    if ((left.has(a) && right.has(b)) || (left.has(b) && right.has(a))) return s.slot;
  }
  return null;
}

export function resolveMatchups(
  bracket: BracketSlot[],
  winners: Partial<Record<number, string>>
): Record<number, [string | null, string | null]> {
  const resolve = (e: Entrant) => ("team" in e ? e.team : (winners[e.winnerOf] ?? null));
  const out: Record<number, [string | null, string | null]> = {};
  for (const s of bracket) out[s.slot] = [resolve(s.entrants[0]), resolve(s.entrants[1])];
  return out;
}

const KICKOFF = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;

export function validateSeasonConfig(config: SeasonConfig): string[] {
  const errors: string[] = [];
  const { teams, bracket } = config;
  const seenTeams = new Set<string>();
  for (const t of teams) {
    if (t !== t.trim() || t === "") errors.push(`team "${t}" has outer spaces or is empty`);
    if (seenTeams.has(t)) errors.push(`team "${t}" is listed twice in teams`);
    seenTeams.add(t);
  }
  if (bracket === null) return errors;

  const slots = bySlot(bracket);
  const complete = bracket.length === 11 && slots.size === 11 && [...Array(11)].every((_, i) => slots.has(i + 1));
  if (!complete) {
    errors.push(`bracket needs 11 slots numbered 1-11 once each, found ${bracket.length} (${bracket.map((s) => s.slot).join(", ")})`);
    return errors;
  }

  const fed = new Map<number, number>();
  const where = new Map<string, number[]>();
  for (const s of bracket) {
    const [x, y] = s.entrants;
    const label = `slot ${s.slot}`;
    if (!KICKOFF.test(s.kickoff) || Number.isNaN(Date.parse(s.kickoff))) {
      errors.push(`${label}: kickoff "${s.kickoff}" is not an ISO UTC time like 2025-12-20T01:00:00Z`);
    }
    for (const e of s.entrants) {
      if ("team" in e) {
        where.set(e.team, [...(where.get(e.team) ?? []), s.slot]);
        if (!seenTeams.has(e.team)) errors.push(`${label}: team "${e.team}" is not in teams`);
      } else {
        fed.set(e.winnerOf, (fed.get(e.winnerOf) ?? 0) + 1);
      }
    }
    const feeds = (e: Entrant, from: number, to: number) => "winnerOf" in e && e.winnerOf >= from && e.winnerOf <= to;
    const round = getRound(s.slot);
    if (round === "first" && !("team" in x && "team" in y)) errors.push(`${label}: must name two teams`);
    if (round === "quarterfinal" && !(("team" in x && feeds(y, 1, 4)) || ("team" in y && feeds(x, 1, 4)))) {
      errors.push(`${label}: must be one team and the winner of one of slots 1-4`);
    }
    if (round === "semifinal" && !(feeds(x, 5, 8) && feeds(y, 5, 8))) errors.push(`${label}: must be the winners of two of slots 5-8`);
    if (round === "championship" && !(feeds(x, 9, 10) && feeds(y, 9, 10) && "winnerOf" in x && "winnerOf" in y && x.winnerOf !== y.winnerOf)) {
      errors.push(`${label}: must be the winners of slots 9 and 10`);
    }
  }
  for (let n = 1; n <= 10; n++) {
    const count = fed.get(n) ?? 0;
    if (count !== 1) errors.push(`slot ${n} feeds ${count} games, expected exactly 1`);
  }
  for (const [team, at] of where) {
    if (at.length > 1) errors.push(`team "${team}" is in more than one slot (${at.join(", ")})`);
  }
  if (where.size !== 12) errors.push(`bracket must name 12 distinct teams, found ${where.size}`);
  return errors;
}
