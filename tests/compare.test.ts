import test from "node:test";
import assert from "node:assert/strict";
import * as c from "@/lib/compare";
import type { ScoringGame } from "@/lib/scoring";
import { seasonData } from "./fixtures/bracket";

const bowl = (id: string, day: number, o: Partial<ScoringGame> = {}): ScoringGame => ({
  id, name: "Some Bowl", gameDate: `2025-12-${String(day).padStart(2, "0")}T18:00:00Z`, isComplete: false,
  homeTeamId: `h${id}`, awayTeamId: `a${id}`, winningTeamId: null, homeTeamScore: null, awayTeamScore: null,
  cfpSlot: null, pointValue: 1, ...o
});
const done = (id: string, day: number, o: Partial<ScoringGame> = {}) =>
  bowl(id, day, { isComplete: true, winningTeamId: `h${id}`, homeTeamScore: 20, awayTeamScore: 10, ...o });
const pick = (userId: string, gameId: string, winningTeamId: string, pointsEarned: number | null = null) =>
  ({ userId, gameId, winningTeamId, pointsEarned });
const RESULTS = { 1: "B", 2: "C", 3: "E", 4: "G", 5: "B", 6: "C", 7: "Q7", 8: "G" };

test("rows: pending first, then finished, each by date; only games either player picked; differing marked", () => {
  const data = seasonData({
    bowls: [done("b1", 1), bowl("b2", 5), bowl("b3", 6), bowl("b4", 7)],
    picks: [pick("u1", "b1", "hb1", 1), pick("u2", "b1", "ab1", 0), pick("u1", "b2", "hb2"), pick("u1", "b3", "hb3"), pick("u2", "b3", "hb3")]
  });
  const rows = c.compareRows(data, ["u1", "u2"]);
  assert.deepEqual(rows.map((r) => [r.gameId, r.status, r.differs]), [["b2", "pending", true], ["b3", "pending", false], ["b1", "final", true]]);
  assert.deepEqual(rows[0].picks, { u1: "hb2", u2: null });
});

test("groups: differences still to play, then finished, most points first; agreements last; who gained; overlap per pair", () => {
  const data = seasonData({
    bowls: [done("f1", 1), done("f2", 2, { pointValue: 3 }), bowl("p1", 5), bowl("p2", 6, { pointValue: 4 }), bowl("p3", 7)],
    picks: [
      pick("u1", "f1", "hf1", 1), pick("u2", "f1", "af1", 0),
      pick("u1", "f2", "af2", 0), pick("u2", "f2", "hf2", 3),
      pick("u1", "p1", "hp1"), pick("u2", "p1", "ap1"),
      pick("u1", "p2", "hp2"), pick("u2", "p2", "ap2"),
      pick("u1", "p3", "hp3"), pick("u2", "p3", "hp3")
    ]
  });
  const rows = c.compareRows(data, ["u1", "u2"]);
  const g = c.groupRows(rows);
  assert.deepEqual([g.undecided.map((r) => r.gameId), g.decided.map((r) => r.gameId), g.agreed.map((r) => r.gameId)], [["p2", "p1"], ["f2", "f1"], ["p3"]]);
  assert.deepEqual(g.decided.map(c.gainers), [["u2"], ["u1"]]);
  assert.deepEqual(c.gainers(g.undecided[0]), []);
  assert.deepEqual(c.overlap(rows, "u1", "u2"), { games: 5, agree: 1, differ: 4, undecided: 2, atStake: 5, decided: 2, gained: { me: 1, them: 3 } });
});

test("overlap is per pair: a third player's picks and games neither of the two picked do not count", () => {
  const data = seasonData({
    bowls: [bowl("p1", 5), bowl("p2", 6)],
    picks: [pick("u1", "p1", "hp1"), pick("u2", "p1", "hp1"), pick("u3", "p1", "ap1"), pick("u3", "p2", "hp2")]
  });
  const rows = c.compareRows(data, ["u1", "u2", "u3"]);
  assert.deepEqual(rows.map((r) => r.differs), [true, true]);
  assert.deepEqual(c.overlap(rows, "u1", "u2"), { games: 1, agree: 1, differ: 0, undecided: 0, atStake: 0, decided: 0, gained: { me: 0, them: 0 } });
  assert.equal(c.overlap(rows, "u1", "u3").undecided, 2);
});

test("a pick on a team already knocked out is marked out on games still to play", () => {
  const data = seasonData({ results: RESULTS, picks: [pick("u1", "s11", "A"), pick("u2", "s11", "B")] });
  const row = c.compareRows(data, ["u1", "u2"]).find((r) => r.gameId === "s11")!;
  assert.deepEqual([row.status, row.out], ["pending", ["u1"]]);
});

// u2 leads u1 by `lead` (negative: u1 leads); b4 (2 pts), b5 (1), b6 (1) pending, u1 and u2 pick opposite teams
const bowls = (lead: number) => seasonData({
  bowls: [done("b1", 1), bowl("b4", 20, { pointValue: 2 }), bowl("b5", 21), bowl("b6", 22)],
  picks: [
    pick("u1", "b1", "hb1", lead < 0 ? -lead : 0), pick("u2", "b1", "hb1", lead > 0 ? lead : 0),
    ...["b4", "b5", "b6"].flatMap((g) => [pick("u1", g, `h${g}`), pick("u2", g, `a${g}`)])
  ]
});

test("bowls only: the fewest games, biggest first, that get me past them", () => {
  const p = c.passPlan(bowls(1), "u1", "u2")!;
  assert.deepEqual([p.gap, p.bestSwing, p.outlook, p.needed.map((n) => n.gameId)], [1, 4, "can-pass", ["b4"]]);
  assert.deepEqual(p.scenario.winners, { b4: p.needed[0].teamId });
});
test("equal swing ties, smaller swing is out of reach, a lead is ahead", () => {
  assert.equal(c.passPlan(bowls(4), "u1", "u2")!.outlook, "can-tie");
  assert.equal(c.passPlan(bowls(5), "u1", "u2")!.outlook, "out-of-reach");
  assert.equal(c.passPlan(bowls(-2), "u1", "u2")!.outlook, "ahead");
  assert.equal(c.passPlan(bowls(1), "u1", "u1"), null);
});

const withBowl = (extra: ReturnType<typeof pick>[], lead: number) => seasonData({
  results: RESULTS,
  bowls: [done("b1", 1, { pointValue: 1 })],
  picks: [pick("u2", "b1", "hb1", lead), pick("u1", "b1", "ab1", 0), ...extra]
});

test("bracket: my champion has to win the semifinal too, and the plan says so", () => {
  const data = withBowl([pick("u1", "s9", "C"), pick("u1", "s11", "C"), pick("u2", "s9", "B"), pick("u2", "s11", "B")], 6);
  const p = c.passPlan(data, "u1", "u2")!;
  assert.deepEqual([p.bestSwing, p.outlook, p.needed.map((n) => n.gameId)], [7, "can-pass", ["s11", "s9"]]);
  assert.deepEqual(p.scenario.winners, { s9: "C", s11: "C" });
});
test("when my pick is out, the best case still keeps their pick from winning", () => {
  const data = withBowl([pick("u1", "s11", "A"), pick("u2", "s11", "B")], 3);
  assert.equal(c.passPlan(data, "u1", "u2")!.bestSwing, 0);
});
test("tiebreak can be the difference; a finished game with no winner never counts", () => {
  const data = seasonData({
    results: RESULTS,
    bowls: [done("b1", 1, { pointValue: 3 }), done("b2", 2, { winningTeamId: null })],
    picks: [pick("u2", "b1", "hb1", 3), pick("u1", "b1", "ab1", 0), pick("u1", "b2", "hb2", 0), pick("u2", "b2", "ab2", 0)],
    scorePredictions: [{ userId: "u1", score: 50 }, { userId: "u2", score: 70 }]
  });
  const p = c.passPlan(data, "u1", "u2")!;
  assert.deepEqual([p.gap, p.bestSwing, p.outlook, p.needsTiebreak, p.needed], [3, 4, "can-pass", true, []]);
});

test("needed counts the real net: a feeder game I lose, and a forced tiebreak loss, both raise the bar", () => {
  // gap 3; s9 (3 pts) is theirs, so my champion's path costs 3; b4 (2 pts) is mine
  const feeder = seasonData({
    results: RESULTS,
    bowls: [done("b1", 1, { pointValue: 3 }), bowl("b4", 20, { pointValue: 2 })],
    picks: [pick("u2", "b1", "hb1", 3), pick("u1", "b1", "ab1", 0), pick("u1", "s11", "C"), pick("u1", "b4", "hb4"), pick("u2", "s9", "C"), pick("u2", "b4", "ab4")]
  });
  const p = c.passPlan(feeder, "u1", "u2")!;
  assert.deepEqual([p.outlook, p.needed.map((n) => n.gameId)], ["can-tie", ["s11", "b4"]]);
  assert.deepEqual(p.scenario.winners, { s9: "C", s11: "C", b4: "hb4" });
  // gap 2; only u2 has a guess, so -4 is certain; b4 (5) alone nets 1, b5 (1) is needed too
  const forced = seasonData({
    bowls: [done("b1", 1, { pointValue: 2 }), bowl("b4", 20, { pointValue: 5 }), bowl("b5", 21)],
    picks: [pick("u2", "b1", "hb1", 2), pick("u1", "b1", "ab1", 0), pick("u1", "b4", "hb4"), pick("u2", "b4", "ab4"), pick("u1", "b5", "hb5"), pick("u2", "b5", "ab5")],
    scorePredictions: [{ userId: "u2", score: 50 }]
  });
  const q = c.passPlan(forced, "u1", "u2")!;
  assert.deepEqual([q.bestSwing, q.outlook, q.needed.map((n) => n.gameId), q.needsTiebreak], [2, "can-tie", ["b4", "b5"], false]);
});
