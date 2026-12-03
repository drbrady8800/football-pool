import test from "node:test";
import assert from "node:assert/strict";
import * as ps from "@/lib/pick-summary";
import type { ScoringGame, SeasonScoringData } from "@/lib/scoring";
import { seasonData } from "./fixtures/bracket";

const bowl = (id: string, day: number, o: Partial<ScoringGame> = {}): ScoringGame => ({
  id, name: "Some Bowl", gameDate: `2025-12-${String(day).padStart(2, "0")}T18:00:00Z`, isComplete: false,
  homeTeamId: "h", awayTeamId: "a", winningTeamId: null, homeTeamScore: null, awayTeamScore: null,
  cfpSlot: null, pointValue: 1, ...o
});
const picks = (gameId: string, teams: string[]) =>
  teams.map((t, i) => ({ userId: `p${gameId}${i}`, gameId, winningTeamId: t, pointsEarned: null }));
const build = (bowls: ScoringGame[], p: ReturnType<typeof picks>): SeasonScoringData => ({ ...seasonData({ bowls }), picks: p });

test("counts and shares; ties by team id; a game nobody picked is absent", () => {
  const data = build([bowl("b1", 5), bowl("b2", 6)], [...picks("b1", ["h", "h", "h", "a"]), ...picks("b2", ["z", "y"])]);
  const s = ps.summarizePicks(data);
  assert.deepEqual(s.b1, { gameId: "b1", pickers: 4, teams: [{ teamId: "h", count: 3, share: 0.75 }, { teamId: "a", count: 1, share: 0.25 }] });
  assert.deepEqual(s.b2.teams.map((t) => t.teamId), ["y", "z"]);
  assert.equal(s.s1, undefined);
});

test("card split: the row's two teams and everyone else; no summary is all zeros", () => {
  const data = seasonData({ results: { 1: "B", 2: "C", 3: "E", 4: "G", 5: "B", 6: "C" }, picks: [
    { userId: "u1", gameId: "s9", winningTeamId: "B", pointsEarned: null },
    { userId: "u2", gameId: "s9", winningTeamId: "C", pointsEarned: null },
    { userId: "u3", gameId: "s9", winningTeamId: "A", pointsEarned: null }] });
  const s = ps.summarizePicks(data);
  assert.deepEqual(ps.cardSplit(s.s9, "B", "C"), { home: 1, away: 1, other: 1, pickers: 3 });
  assert.deepEqual(ps.cardSplit(undefined, "B", "C"), { home: 0, away: 0, other: 0, pickers: 0 });
});

test("highlights: locks need 5 pickers and 0.8; against the crowd lists the minority; upsets; no-winner and finished are never locks", () => {
  const data = build(
    [bowl("l5", 5), bowl("l4", 6), bowl("c1", 7), bowl("u0", 8, { isComplete: true, winningTeamId: "a" }),
     bowl("u1", 9, { isComplete: true, winningTeamId: "a" }), bowl("nw", 10, { isComplete: true }),
     bowl("fin", 11, { isComplete: true, winningTeamId: "h" })],
    [...picks("l5", ["h", "h", "h", "h", "a"]), ...picks("l4", ["h", "h", "h", "h"]),
     ...picks("c1", ["h", "h", "h", "h", "h", "h", "h", "h", "a", "a"]),
     ...picks("u0", ["h", "h"]), ...picks("u1", ["h", "a", "h"]), ...picks("nw", ["h", "a"]), ...picks("fin", ["h", "h", "h", "h", "h"])]
  );
  const h = ps.pickHighlights(data, ps.summarizePicks(data));
  assert.deepEqual(h.locks.map((l) => [l.gameId, l.share]), [["l5", 0.8], ["c1", 0.8]]); // l4 has 4 pickers; same share, l5 earlier
  assert.deepEqual(h.againstTheCrowd.map((x) => [x.gameId, x.teamId, x.userIds, x.share]), [["l5", "a", ["pl54"], 0.2], ["c1", "a", ["pc18", "pc19"], 0.2]]);
  assert.deepEqual(h.upsets.map((u) => [u.gameId, u.count, u.share]), [["u0", 0, 0], ["u1", 1, 1 / 3]]);
});
