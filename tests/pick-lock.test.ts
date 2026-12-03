import test from "node:test";
import assert from "node:assert/strict";
import { getLockAt, hideUntilLock, isLocked } from "@/lib/pick-lock";

const g = (d: string) => ({ gameDate: d });
const games = [g("2025-12-20T17:00:00Z"), g("2025-12-13T17:00:00Z")];
test("locks at the season's first kickoff; no games, no lock", () => {
  assert.equal(getLockAt(games)!.toISOString(), "2025-12-13T17:00:00.000Z");
  assert.equal(getLockAt([]), null);
  assert.equal(isLocked(games, new Date("2025-12-13T16:59:59.999Z")), false);
  assert.equal(isLocked(games, new Date("2025-12-13T17:00:00.000Z")), true);
  assert.equal(isLocked([], new Date()), false);
});
test("before lock, nobody's picks or guesses leave the server; games and players do", () => {
  const data = { games, users: [{ id: "u1", name: "A" }], picks: [{ userId: "u1" }], scorePredictions: [{ userId: "u1", score: 50 }] };
  const before = hideUntilLock(data, new Date("2025-12-01T00:00:00Z"));
  assert.deepEqual([before.locked, before.lockAt, before.data.picks, before.data.scorePredictions, before.data.users.length],
    [false, "2025-12-13T17:00:00.000Z", [], [], 1]);
  assert.equal(hideUntilLock(data, new Date("2026-01-01T00:00:00Z")).data, data);
});
