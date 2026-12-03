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

import * as pw from "@/lib/pick-lock";
const d = (s: string) => new Date(s);
const k = [{ gameDate: d("2026-12-20T17:00:00Z") }, { gameDate: "2026-12-19T23:00:00Z" }]; // second: a CFP placeholder, earliest
test("lock is the earliest kickoff, placeholders included; the instant itself is locked", () => {
  assert.deepEqual(pw.picksWindow(2026, k, d("2026-12-19T22:59:59Z")), { season: 2026, state: "open", locksAt: "2026-12-19T23:00:00.000Z" });
  assert.equal(pw.picksWindow(2026, k, d("2026-12-19T23:00:00Z")).state, "locked");
  assert.deepEqual(pw.picksWindow(2026, [], d("2026-12-01T00:00:00Z")), { season: 2026, state: "none", locksAt: null });
});
test("before lock only your own picks; after lock everyone's", () => {
  const open = pw.picksWindow(2026, k, d("2026-12-01T00:00:00Z"));
  const locked = pw.picksWindow(2026, k, d("2026-12-20T00:00:00Z"));
  assert.deepEqual([pw.canSeePicks(open, "me", "me"), pw.canSeePicks(open, "me", "you"), pw.canSeePicks(open, null, "you"),
    pw.canSeePicks(locked, null, "you")], [true, false, false, true]);
});
test("countdown words, no date or time", () => {
  const now = d("2026-12-01T00:00:00Z");
  const at = (ms: number) => pw.formatCountdown(new Date(now.getTime() + ms), now);
  const M = 60_000, H = 60 * M, D = 24 * H;
  assert.deepEqual([at(3 * D + 4 * H + 5 * M), at(D), at(5 * H + 12 * M), at(42 * M), at(M), at(30_000), at(0), at(-M)], [
    "Picks lock in 3 days 4 hours", "Picks lock in 1 day", "Picks lock in 5 hours 12 minutes", "Picks lock in 42 minutes",
    "Picks lock in 1 minute", "Picks lock in less than a minute", "Picks are locked", "Picks are locked"]);
});
