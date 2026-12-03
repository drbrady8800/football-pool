import test from "node:test";
import assert from "node:assert/strict";
import * as s from "@/lib/scoring";

const game = (id: string, day: string, o: Partial<s.ScoringGame> = {}): s.ScoringGame => ({
  id, name: "Some Bowl", gameDate: `2026-01-${day}T01:00:00Z`, isComplete: true,
  homeTeamId: `h${id}`, awayTeamId: `a${id}`, winningTeamId: `h${id}`, homeTeamScore: 20, awayTeamScore: 10,
  cfpSlot: null, pointValue: 1, ...o
});
const champ = (o: Partial<s.ScoringGame> = {}) => game("c", "20", { cfpSlot: 11, pointValue: 4, ...o });
const pick = (userId: string, gameId: string, pointsEarned: number | null = 1) =>
  ({ userId, gameId, winningTeamId: `h${gameId}`, pointsEarned });
const users = ["u1", "u2", "none"].map((id) => ({ id, name: id }));
const run = (o: Partial<s.SeasonScoringData>) =>
  s.computeTimeline({ users, games: [], picks: [], scorePredictions: [], ...o });
const pts = (rows: s.TimelineRow[]) => rows.map((r) => [r.gameId, r.points]);

test("games sharing a kickoff make one row each, whatever order picks arrive in", () => {
  const games = [game("y", "03"), game("x", "03"), game("w", "02")];
  const picks = [pick("u1", "y"), pick("u2", "x"), pick("u2", "w"), pick("u1", "x"), pick("u2", "y"), pick("u1", "w")];
  assert.deepEqual(pts(run({ games, picks })), [["w", { u1: 1, u2: 1 }], ["x", { u1: 2, u2: 2 }], ["y", { u1: 3, u2: 3 }]]);
});
test("no pick on a game carries the total forward; late starters begin at 0, not a hole", () => {
  const rows = run({ games: [game("1", "01"), game("2", "02")], picks: [pick("u1", "1"), pick("u2", "2")] });
  assert.deepEqual(pts(rows), [["1", { u1: 1, u2: 0 }], ["2", { u1: 1, u2: 1 }]]);
});
test("players with no pick on a finished game, pending games, other seasons and unpicked games are left out", () => {
  const rows = run({
    games: [game("1", "01"), game("p", "02", { isComplete: false, winningTeamId: null }), game("z", "01")],
    picks: [pick("u1", "1"), pick("u1", "p", null), pick("none", "p", null), pick("u2", "old")]
  });
  assert.deepEqual(pts(rows), [["1", { u1: 1 }]]);
  assert.deepEqual(run({}), []);
});
test("finished game without a winner is a flat row", () => {
  const rows = run({ games: [game("1", "01"), game("2", "02", { winningTeamId: null })], picks: [pick("u1", "1"), pick("u1", "2", null)] });
  assert.deepEqual(pts(rows), [["1", { u1: 1 }], ["2", { u1: 1 }]]);
});
test("tie breaker row: last, adds points, skips non-players, and ends at the leaderboard's totals", () => {
  const data = {
    users, games: [champ(), game("1", "02")],
    picks: [pick("u1", "1"), pick("u1", "c", 4), pick("u2", "c", 0)],
    scorePredictions: [{ userId: "u1", score: 30 }, { userId: "none", score: 30 }]
  };
  const rows = s.computeTimeline(data);
  assert.deepEqual(rows.map((r) => [r.gameId, r.isCfp]), [["1", false], ["c", true], [s.TIEBREAK_ROW_ID, true]]);
  assert.deepEqual(rows[2].points, { u1: 9, u2: 0 });
  assert.equal(rows[2].gameDate, "2026-01-20T01:00:00.000Z");
  for (const st of s.computeStandings(data)) assert.equal((rows[2].points as Record<string, number>)[st.userId], st.points);
});
test("no tie breaker row until the championship is complete, or when nobody guessed", () => {
  const games = [champ({ isComplete: false, winningTeamId: null }), game("1", "02")];
  assert.equal(run({ games, picks: [pick("u1", "1")], scorePredictions: [{ userId: "u1", score: 30 }] }).length, 1);
  assert.equal(run({ games: [champ()], picks: [pick("u1", "c", 4)] }).length, 1);
});
