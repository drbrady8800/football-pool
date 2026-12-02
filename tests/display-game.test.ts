import test from "node:test";
import assert from "node:assert/strict";
import { getDisplayGame } from "@/components/game-card/display-game";

const [A, B, C] = ["A", "B", "C"].map((id) => ({ id })) as any[];
const game = (o: object) => Object.freeze({ id: "g", isComplete: false, homeTeam: A, awayTeam: B, ...o }) as any;
const teams = (g: any) => [g.homeTeam.id, g.awayTeam.id];

test("same matchup: the game itself comes back", () => {
  const g = game({});
  assert.equal(getDisplayGame(g, B, A), g);
});
test("TBD slot: picked matchup, winner at home, frozen input untouched", () => {
  const g = game({ homeTeam: null });
  assert.deepEqual(teams(getDisplayGame(g, C, B)), ["C", "B"]);
  assert.equal(g.homeTeam, null);
});
test("pending game with a different real matchup shows the picked one", () => {
  assert.deepEqual(teams(getDisplayGame(game({}), C, A)), ["C", "A"]);
});
test("completed game keeps the real matchup", () => {
  assert.deepEqual(teams(getDisplayGame(game({ isComplete: true }), C, A)), ["A", "B"]);
});
