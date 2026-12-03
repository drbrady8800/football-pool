import { getSlotPointValue, resolveMatchups, type BracketSlot } from "@/lib/cfp";
import type { ScoringGame, ScoringPick, ScoringUser, SeasonScoringData } from "@/lib/scoring";
import type { Prediction } from "@/lib/types";

const t = (team: string) => ({ team });
const w = (winnerOf: number) => ({ winnerOf }) as { winnerOf: BracketSlot["slot"] };
const slot = (n: number, a: object, b: object): BracketSlot =>
  ({ slot: n, name: `Slot ${n}`, kickoff: "2025-12-20T18:00:00Z", entrants: [a, b] }) as BracketSlot;

export const BRACKET: BracketSlot[] = [
  slot(1, t("A"), t("B")), slot(2, t("C"), t("D")), slot(3, t("E"), t("F")), slot(4, t("G"), t("H")),
  slot(5, t("Q5"), w(1)), slot(6, t("Q6"), w(2)), slot(7, t("Q7"), w(3)), slot(8, t("Q8"), w(4)),
  slot(9, w(5), w(6)), slot(10, w(7), w(8)), slot(11, w(9), w(10))
];

export function seasonData(o: {
  results?: Partial<Record<number, string>>;
  bowls?: ScoringGame[];
  picks?: ScoringPick[];
  users?: ScoringUser[];
  scorePredictions?: Prediction[];
} = {}): SeasonScoringData {
  const results = o.results ?? {};
  const matchups = resolveMatchups(BRACKET, results);
  const slotGames: ScoringGame[] = BRACKET.map((s) => {
    const [home, away] = matchups[s.slot];
    const winner = results[s.slot] ?? null;
    const done = winner !== null;
    return {
      id: `s${s.slot}`, name: s.name, gameDate: `2025-12-${10 + s.slot}T18:00:00Z`, isComplete: done,
      homeTeamId: home, awayTeamId: away, winningTeamId: winner,
      homeTeamScore: done ? (winner === home ? 30 : 20) : null, awayTeamScore: done ? (winner === home ? 20 : 30) : null,
      cfpSlot: s.slot, pointValue: getSlotPointValue(s.slot)
    };
  });
  return {
    users: o.users ?? [{ id: "u1", name: "Zed" }, { id: "u2", name: "Amy" }, { id: "u3", name: "Cy" }],
    games: [...slotGames, ...(o.bowls ?? [])],
    picks: o.picks ?? [],
    scorePredictions: o.scorePredictions ?? [],
    bracket: BRACKET
  };
}
