import test from "node:test";
import assert from "node:assert/strict";
import { getPickState, groupPicks } from "@/lib/pick-state";

const game = (id: string, day: number, o: object = {}) => ({
  id,
  gameDate: `2025-12-${String(day).padStart(2, "0")}T18:00:00Z`,
  isComplete: false,
  winningTeamId: null as string | null,
  cfpSlot: null as number | null,
  ...o
});
const done = (w: string | null) => ({ isComplete: true, winningTeamId: w });

test("pending: alive, unless the picked team lost a CFP game and this is a CFP game", () => {
  assert.equal(getPickState(game("1", 20), "x", ["x"]), "alive");
  assert.equal(getPickState(game("1", 20, { cfpSlot: 5 }), "x", []), "alive");
  assert.equal(getPickState(game("1", 20, { cfpSlot: 5 }), "x", ["x"]), "dead");
});
test("finished: winner decides, and no winner yet is neither right nor wrong", () => {
  assert.equal(getPickState(game("1", 20, done("x")), "x", ["x"]), "correct");
  assert.equal(getPickState(game("1", 20, done("y")), "x", []), "incorrect");
  assert.equal(getPickState(game("1", 20, done(null)), "x", []), "undecided");
});
test("alive first, dead next, finished last; each by date, then id; input untouched", () => {
  const p = (g: ReturnType<typeof game>, winningTeamId = "x") => ({ game: g, winningTeamId });
  const picks = Object.freeze([
    p(game("f2", 21, done("y"))),
    p(game("f1", 20, done("x"))),
    p(game("f3", 22, done(null))),
    p(game("d1", 10, { cfpSlot: 5 }), "out"),
    p(game("a3", 30)),
    p(game("b", 25)),
    p(game("a", 25))
  ]);
  const g = groupPicks([...picks], ["out"]);
  const ids = (xs: { game: { id: string } }[]) => xs.map((x) => x.game.id);
  assert.deepEqual([ids(g.alive), ids(g.dead), ids(g.finished)], [["a", "b", "a3"], ["d1"], ["f1", "f2", "f3"]]);
  assert.equal(picks[0].game.id, "f2");
});
test("a Date and an ISO string compare as the same instant", () => {
  const later = { game: { ...game("a", 1), gameDate: new Date("2025-12-31T00:30:00Z") }, winningTeamId: "x" };
  const sooner = { game: game("b", 30), winningTeamId: "x" };
  assert.deepEqual(groupPicks([later, sooner], []).alive.map((x) => x.game.id), ["b", "a"]);
});
