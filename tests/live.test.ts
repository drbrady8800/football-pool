import test from "node:test";
import assert from "node:assert/strict";
import { deriveLiveStatus, displayStatus, formatLiveStatus, isInLiveWindow, planLiveStatus, type LiveGame } from "@/lib/live";

const g = (o: Partial<LiveGame> = {}): LiveGame => ({ gameDate: "2026-12-20T20:00:00Z", isComplete: false, ...o });
const at = (iso: string) => new Date(iso);

test("live window: 10 minutes before kickoff to 8 hours after, never when complete", () => {
  assert.deepEqual(["2026-12-20T19:49:00Z", "2026-12-20T19:50:00Z", "2026-12-21T04:00:00Z", "2026-12-21T04:01:00Z"]
    .map((t) => isInLiveWindow(g(), at(t))), [false, true, true, false]);
  assert.equal(isInLiveWindow(g({ isComplete: true }), at("2026-12-20T21:00:00Z")), false);
});
test("derived live status", () => {
  assert.deepEqual([g(), g(), g(), g({ isComplete: true })].map((x, i) =>
    deriveLiveStatus(x, at(["2026-12-20T19:59:00Z", "2026-12-20T20:00:00Z", "2026-12-21T09:00:00Z", "2026-12-20T19:00:00Z"][i]))),
    ["scheduled", "in_progress", "in_progress", "completed"]);
});
test("display status and label", () => {
  const now = at("2026-12-20T21:00:00Z");
  const games = [g(), g({ isComplete: true }), g({ gameDate: "2026-12-20T21:30:00Z" }), g({ gameDate: "2026-12-19T20:00:00Z" })];
  assert.deepEqual(games.map((x) => displayStatus(x, now)), ["live", "final", "upcoming", "upcoming"]);
  assert.deepEqual(games.map((x) => formatLiveStatus(x, now)), ["In progress", "Final", "", ""]);
});
test("planLiveStatus writes changed rows only and skips complete rows of a closed season", () => {
  const now = at("2026-12-20T21:00:00Z");
  const past = new Date("2026-12-20T20:00:00Z");
  const rows = [
    { id: "A", gameDate: past, isComplete: false, liveStatus: "scheduled" as const },
    { id: "B", gameDate: past, isComplete: false, liveStatus: "in_progress" as const },
    { id: "C", gameDate: past, isComplete: true, liveStatus: "in_progress" as const },
    { id: "D", gameDate: new Date("2026-12-21T20:00:00Z"), isComplete: false, liveStatus: null }
  ];
  assert.deepEqual(planLiveStatus(rows, now, false), [
    { id: "A", liveStatus: "in_progress" },
    { id: "C", liveStatus: "completed" },
    { id: "D", liveStatus: "scheduled" }
  ]);
  assert.deepEqual(planLiveStatus(rows, now, true).map((r) => r.id), ["A", "D"]);
});
