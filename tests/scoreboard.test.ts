import test from "node:test";
import assert from "node:assert/strict";
import { buildScoreboard, type GameWithTeams } from "@/lib/scoreboard";
import type { SeasonScoringData } from "@/lib/scoring";

const now = new Date("2026-12-20T20:00:00Z");
const at = (mins: number) => new Date(now.getTime() + mins * 60_000).toISOString();
const team = (id: string) => ({ id, name: id, abbreviation: id, primaryColor: "#000", logoUrl: "x" });
let n = 0;
const game = (id: string, mins: number, o: Partial<GameWithTeams> = {}): GameWithTeams => ({
  id, name: id, gameDate: at(mins), isComplete: false, homeTeamId: `${id}h`, awayTeamId: `${id}a`,
  winningTeamId: null, homeTeamScore: null, awayTeamScore: null, cfpSlot: null, pointValue: 1,
  homeTeam: team(`${id}h`), awayTeam: team(`${id}a`), ...o
});
const scoring = (gs: GameWithTeams[], picks: [string, string, string][] = [], preds: [string, number][] = []): SeasonScoringData => ({
  users: ["u1", "u2", "u3"].map((id) => ({ id, name: id })),
  games: gs,
  picks: picks.map(([userId, gameId, winningTeamId]) => ({ userId, gameId, winningTeamId, pointsEarned: null })),
  scorePredictions: preds.map(([userId, score]) => ({ userId, score }))
});
const build = (gs: GameWithTeams[], extra: Partial<Parameters<typeof buildScoreboard>[0]> = {}) =>
  buildScoreboard({ season: 2026, now, games: gs, pickCounts: {}, scoring: scoring(gs), ...extra });

test("selection and order", () => {
  const gs = [
    game("old", -2 * 24 * 60, { isComplete: true }), game("stuck", -600), game("final3h", -180, { isComplete: true }),
    game("later", 120), game("soon", 30), game("live", -60)
  ];
  const snap = build(gs, { pickCounts: { live: { liveh: 2, livea: 1 }, soon: { soonh: 5 } } });
  assert.deepEqual(snap.games.map((g) => g.id), ["live", "soon", "final3h"]);
  assert.equal(snap.games[1].picks, null);
  assert.deepEqual(snap.games[0].picks, { total: 3, home: 2, away: 1 });
  assert.deepEqual(snap.games.map((g) => g.statusLabel), ["In progress", "", "Final"]);
});

test("if games ended now: leader moves up, tie and missing scores give nothing, championship total", () => {
  const picks: [string, string, string][] = [["u1", "live", "livea"], ["u2", "live", "liveh"]];
  const live = (h: number | null, a: number | null) => game("live", -60, { homeTeamScore: h, awayTeamScore: a, pointValue: 2 });
  // u1 starts ahead with a point from an earlier game; u2 picked the home leader
  const done = (id: string) => game(id, -1000, { isComplete: true, winningTeamId: `${id}h`, homeTeamScore: 1, awayTeamScore: 0 });
  const p2 = [...picks, ["u1", "d1", "d1h"], ["u2", "d1", "d1a"]] as [string, string, string][];
  const withPoints = (g: GameWithTeams) => {
    const gs = [g, done("d1")];
    const s = scoring(gs, p2);
    s.picks.forEach((p) => { if (p.gameId === "d1") p.pointsEarned = p.userId === "u1" ? 1 : 0; });
    return { gs, s };
  };
  let { gs, s } = withPoints(live(21, 14));
  let rows = build(gs, { scoring: s }).ifEndsNow!;
  assert.equal(rows.find((r) => r.userId === "u2")!.move, 1);
  assert.equal(rows.find((r) => r.userId === "u1")!.move, -1);
  ({ gs, s } = withPoints(live(14, 14)));
  assert.equal(build(gs, { scoring: s }).ifEndsNow, null);
  ({ gs, s } = withPoints(live(null, null)));
  const snap = build(gs, { scoring: s });
  assert.equal(snap.ifEndsNow, null);
  assert.deepEqual([snap.games[0].home.score, snap.games[0].away.score], [null, null]);

  const champ = game("champ", -60, { cfpSlot: 11, homeTeamScore: 30, awayTeamScore: 20 });
  const cs = scoring([champ], [["u1", "champ", "champh"], ["u2", "champ", "champh"], ["u3", "champ", "champh"]],
    [["u1", 70], ["u2", 50], ["u3", 60]]);
  const top = build([champ], { scoring: cs }).ifEndsNow!;
  assert.equal(top[0].userId, "u2");
});

test("pollAfterMs", () => {
  assert.equal(build([game("live", -60)]).pollAfterMs, 30000);
  assert.equal(build([game("soon", 20)]).pollAfterMs, 600000);
  assert.equal(build([game("later", 180)]).pollAfterMs, null);
});

test("a game with a missing team still builds", () => {
  const snap = build([game("live", -60, { homeTeam: null, homeTeamId: null })]);
  assert.equal(snap.games[0].home.id, null);
});
