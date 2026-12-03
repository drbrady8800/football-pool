import test from "node:test";
import assert from "node:assert/strict";
import {
  autoSyncEnabled, isAutoSyncSeason, monthKey, planAutoSync, readSyncSettings,
  type SyncStateView
} from "@/lib/auto-sync";
import type { LiveGame } from "@/lib/live";
import { mockSeasonConfig } from "@/config/seasons/mock";

const now = new Date("2026-12-20T21:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);
const MIN = 60_000;
const HOUR = 60 * MIN;
const settings = readSyncSettings({});
const liveGame: LiveGame = { gameDate: "2026-12-20T20:00:00Z", isComplete: false };
const futureGame: LiveGame = { gameDate: "2026-12-22T20:00:00Z", isComplete: false };
const state = (o: Partial<SyncStateView> = {}): SyncStateView => ({
  claimedAt: null, finishedAt: null, lastFullAt: null, lastErrorAt: null, callsRemaining: null, ...o
});
const plan = (o: { state?: SyncStateView | null; games?: LiveGame[]; callsThisMonth?: number; settings?: typeof settings }) =>
  planAutoSync({ now, state: null, games: [liveGame], callsThisMonth: 0, settings, ...o });

test("live games: due when never synced or past the interval (10 min default)", () => {
  assert.deepEqual(plan({ state: state() }), { kind: "live" });
  assert.deepEqual(plan({ state: state({ lastFullAt: ago(12 * MIN) }) }), { kind: "live" });
  assert.deepEqual(plan({ state: state({ lastFullAt: ago(8 * MIN) }) }), { kind: "none", reason: "fresh" });
  const five = readSyncSettings({ LIVE_SYNC_MINUTES: "5" });
  assert.deepEqual(plan({ state: state({ lastFullAt: ago(6 * MIN) }), settings: five }), { kind: "live" });
  const fifteen = readSyncSettings({ LIVE_SYNC_MINUTES: "15" });
  assert.deepEqual(plan({ state: state({ lastFullAt: ago(12 * MIN) }), settings: fifteen }), { kind: "none", reason: "fresh" });
});

test("upcoming games: full sync every 12 hours; all complete or none is idle", () => {
  const games = [futureGame];
  assert.deepEqual(plan({ games, state: state() }), { kind: "full" });
  assert.deepEqual(plan({ games, state: state({ lastFullAt: ago(13 * HOUR) }) }), { kind: "full" });
  assert.deepEqual(plan({ games, state: state({ lastFullAt: ago(11 * HOUR) }) }), { kind: "none", reason: "fresh" });
  assert.deepEqual(plan({ games: [{ ...futureGame, isComplete: true }] }), { kind: "none", reason: "idle" });
  assert.deepEqual(plan({ games: [] }), { kind: "none", reason: "idle" });
});

test("a game 10 hours past kickoff that CFBD never finished is not live", () => {
  const stale: LiveGame = { gameDate: "2026-12-20T11:00:00Z", isComplete: false };
  assert.deepEqual(plan({ games: [stale], state: state() }), { kind: "full" });
});

test("readSyncSettings", () => {
  assert.equal(readSyncSettings({}).liveIntervalMs, 600000);
  assert.equal(readSyncSettings({}).monthlyCalls, 1000);
  assert.equal(readSyncSettings({ LIVE_SYNC_MINUTES: "1" }).liveIntervalMs, 120000);
  assert.equal(readSyncSettings({ LIVE_SYNC_MINUTES: "x" }).liveIntervalMs, 600000);
});

test("autoSyncEnabled", () => {
  assert.equal(autoSyncEnabled({}), false);
  assert.equal(autoSyncEnabled({ VERCEL_ENV: "preview" }), false);
  assert.equal(autoSyncEnabled({ VERCEL_ENV: "production", AUTO_SYNC: "0" }), false);
  assert.equal(autoSyncEnabled({ VERCEL_ENV: "production" }), true);
  assert.equal(autoSyncEnabled({ AUTO_SYNC: "1" }), true);
});

test("isAutoSyncSeason", () => {
  const open = { season: 2026, closed: false, teams: [], bracket: null };
  assert.equal(isAutoSyncSeason({ ...open, closed: true }, 2026), false);
  assert.equal(isAutoSyncSeason(null, 2026), false);
  assert.equal(isAutoSyncSeason({ ...open, season: 2027 }, 2026), false);
  assert.equal(isAutoSyncSeason(mockSeasonConfig, 2099), false);
  assert.equal(isAutoSyncSeason(open, 2026), true);
});

test("in flight", () => {
  assert.deepEqual(plan({ state: state({ claimedAt: ago(MIN) }) }), { kind: "none", reason: "in_flight" });
  assert.deepEqual(plan({ state: state({ claimedAt: ago(MIN), finishedAt: ago(30_000) }) }), { kind: "live" });
  assert.deepEqual(plan({ state: state({ claimedAt: ago(3 * MIN) }) }), { kind: "live" });
});

test("error backoff", () => {
  assert.deepEqual(plan({ state: state({ lastErrorAt: ago(9 * MIN) }) }), { kind: "none", reason: "backoff" });
  assert.deepEqual(plan({ state: state({ lastErrorAt: ago(11 * MIN) }) }), { kind: "live" });
});

test("budget", () => {
  assert.deepEqual(plan({ callsThisMonth: 800 }), { kind: "none", reason: "budget" });
  assert.deepEqual(plan({ callsThisMonth: 799 }), { kind: "live" });
  assert.deepEqual(plan({ state: state({ callsRemaining: 199, lastFullAt: ago(12 * MIN) }) }), { kind: "none", reason: "budget" });
  // last month's low reading does not block this month
  const lastMonth = new Date("2026-11-30T23:00:00Z");
  assert.deepEqual(plan({ state: state({ callsRemaining: 5, lastFullAt: lastMonth }) }), { kind: "live" });
  assert.deepEqual(plan({ state: state({ callsRemaining: 200 }) }), { kind: "live" });
});

test("monthKey is UTC", () => {
  assert.equal(monthKey(new Date("2026-12-31T23:59:59Z")), "2026-12");
  assert.equal(monthKey(new Date("2027-01-01T00:00:00Z")), "2027-01");
});
