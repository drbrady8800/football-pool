import test from "node:test";
import assert from "node:assert/strict";
import * as s from "@/lib/scoring";

const game = (id: string, o: Partial<s.ScoringGame> = {}): s.ScoringGame => ({
  id, name: "Some Bowl", gameDate: `2025-12-${id.padStart(2, "0")}T18:00:00Z`, isComplete: true,
  homeTeamId: `h${id}`, awayTeamId: `a${id}`, winningTeamId: `h${id}`,
  homeTeamScore: 20, awayTeamScore: 10, ...o
});
const pick = (userId: string, gameId: string, winningTeamId: string, pointsEarned: number | null = null) =>
  ({ userId, gameId, winningTeamId, pointsEarned });
const users = [{ id: "u1", name: "Zed" }, { id: "u2", name: "Amy" }];
const CHAMP = "College Football Playoff National Championship";
const by = (r: ReturnType<typeof s.computeStandings>, id: string) => r.find((x) => x.userId === id)!;

test("point values", () => {
  assert.deepEqual([CHAMP, "CFP Semifinal", "CFP Quarterfinal", "Gator Bowl", null].map(s.getGamePointValue), [4, 3, 2, 1, 1]);
});

test("eliminated: only losers of completed CFP games; null names, teams and winners are safe", () => {
  const n = "College Football Playoff First Round";
  assert.deepEqual(s.getEliminatedTeamIds([
    game("1", { name: n }), game("2"), game("3", { name: null }),
    game("4", { name: n, isComplete: false }), game("5", { name: n, winningTeamId: null }),
    game("6", { name: n, awayTeamId: null })
  ]), ["a1"]);
});

test("tiebreak tiers: closest 4 (shared), within 5 → 3, within 10 → 2, else 0", () => {
  const r = s.getTiebreakResults(
    [["a", 52], ["b", 48], ["c", 55], ["d", 60], ["e", 61]].map(([userId, score]) => ({ userId, score }) as { userId: string; score: number }), 50);
  assert.deepEqual(["a", "b", "c", "d", "e"].map((k) => r[k].points), [4, 4, 3, 2, 0]);
  assert.equal(r.c.difference, 5);
  assert.deepEqual(s.getTiebreakResults([], 50), {});
});

test("championship total is null until complete", () => {
  assert.equal(s.getChampionshipTotal([game("1", { name: CHAMP, isComplete: false })]), null);
  assert.equal(s.getChampionshipTotal([game("1", { name: CHAMP })]), 30);
});

test("max points: pending live picks, plus 4 until all 11 CFP games are decided", () => {
  const pendingPicks = [{ winningTeamId: "x", gameName: CHAMP }, { winningTeamId: "dead", gameName: "CFP Semifinal" }];
  assert.equal(s.getMaxPoints({ currentPoints: 10, pendingPicks, eliminatedTeamIds: ["dead"] }), 18);
  assert.equal(s.getMaxPoints({ currentPoints: 10, pendingPicks: [], eliminatedTeamIds: Array.from({ length: 11 }, (_, i) => `t${i}`) }), 10);
});

test("standings: stored points, pending max, other-season picks ignored, pickless users omitted", () => {
  const r = s.computeStandings({
    users: [...users, { id: "u3", name: "None" }],
    games: [game("1"), game("2", { isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2"), pick("u2", "1", "a1", 0), pick("u2", "old", "x", 4)],
    scorePredictions: []
  });
  assert.deepEqual(r.map((x) => [x.userId, x.points, x.totalPicks, x.maxPoints, x.predictionDifference]),
    [["u1", 1, 1, 6, 100], ["u2", 0, 1, 4, 100]]);
});

test("an exact tiebreaker guess wins the tie; a full tie orders by name", () => {
  const data = {
    users, games: [game("1", { name: CHAMP }), game("2")],
    picks: [pick("u1", "1", "h1", 4), pick("u2", "1", "h1", 4), pick("u2", "2", "a2", 0)],
    scorePredictions: [{ userId: "u1", score: 30 }]
  };
  const r = s.computeStandings(data);
  assert.deepEqual([r[0].userId, r[0].points, r[0].predictionPoints, r[0].predictionDifference], ["u1", 8, 4, 0]);
  const equal = (userId: string, name: string, predictionDifference: number) =>
    ({ userId, name, points: 5, totalPicks: 1, predictionPoints: 0, predictionDifference });
  assert.ok(s.compareStandings(equal("u1", "Zed", 0), equal("u2", "Amy", 3)) < 0);
  assert.ok(s.compareStandings(equal("u1", "Zed", 3), equal("u2", "Amy", 3)) > 0);
});

test("numGames counts the first N completed games; later completed games become pending", () => {
  const data = {
    users, games: [game("1"), game("2"), game("3")],
    picks: ["1", "2", "3"].map((g) => pick("u1", g, `h${g}`, 1)), scorePredictions: []
  };
  const one = by(s.computeStandings(data, { numGames: 1 }), "u1");
  assert.deepEqual([one.points, one.maxPoints], [1, 7]);
  assert.equal(by(s.computeStandings(data, { numGames: 99 }), "u1").points, 3);
});

test("hypothetical: adds pending winners, ignores completed games, applies totalScore, omits maxPoints", () => {
  const r = by(s.computeStandings({
    users, games: [game("1"), game("2", { name: CHAMP, isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2")],
    scorePredictions: [{ userId: "u1", score: 44 }]
  }, { hypothetical: { winners: { "1": "h1", "2": "h2" }, totalScore: 50 } }), "u1");
  assert.deepEqual([r.points, r.totalPicks, r.predictionPoints, r.maxPoints], [9, 2, 4, undefined]);
});

test("extra: hypothetical totalScore of 0 is honoured, not replaced by the real total", () => {
  const r = by(s.computeStandings({
    users, games: [game("1", { name: CHAMP }), game("2", { isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 4)], scorePredictions: [{ userId: "u1", score: 30 }]
  }, { hypothetical: { winners: {}, totalScore: 0 } }), "u1");
  assert.deepEqual([r.predictionPoints, r.predictionDifference], [4, 30]);
});

test("extra: the +4 tiebreak allowance stays until exactly 11 teams are eliminated", () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i}`);
  assert.equal(s.getMaxPoints({ currentPoints: 0, pendingPicks: [], eliminatedTeamIds: ids(10) }), 4);
  assert.equal(s.getMaxPoints({ currentPoints: 0, pendingPicks: [], eliminatedTeamIds: ids(11) }), 0);
});

test("extra: hypothetical totalPicks counts predicted games the user picked even when the pick loses", () => {
  const r = by(s.computeStandings({
    users, games: [game("1"), game("2", { isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2")], scorePredictions: []
  }, { hypothetical: { winners: { "2": "a2" } } }), "u1");
  assert.deepEqual([r.points, r.totalPicks], [1, 2]);
});
