import type { SeasonConfig } from "@/lib/cfp";
import { isMockSeason } from "@/config/seasons/mock";
import { isInLiveWindow, type LiveGame } from "@/lib/live";

export type SyncSettings = {
  liveIntervalMs: number;
  idleIntervalMs: number;
  errorBackoffMs: number;
  inFlightMs: number;
  monthlyCalls: number;
  autoShare: number;
};
export type SyncStateView = {
  claimedAt: Date | null;
  finishedAt: Date | null;
  lastFullAt: Date | null;
  lastErrorAt: Date | null;
  callsRemaining: number | null;
};
export type SyncPlan =
  | { kind: "live" | "full" }
  | { kind: "none"; reason: "in_flight" | "backoff" | "budget" | "fresh" | "idle" };

export const CALLS_PER_ROUND = 1;

const MINUTE = 60_000;

export function readSyncSettings(env: Record<string, string | undefined>): SyncSettings {
  const live = Number(env.LIVE_SYNC_MINUTES);
  const liveMinutes = Number.isFinite(live) && env.LIVE_SYNC_MINUTES?.trim() ? Math.max(2, live) : 10;
  const monthly = Number(env.CFBD_MONTHLY_CALLS);
  return {
    liveIntervalMs: liveMinutes * MINUTE,
    idleIntervalMs: 12 * 60 * MINUTE,
    errorBackoffMs: 10 * MINUTE,
    inFlightMs: 2 * MINUTE,
    monthlyCalls: Number.isFinite(monthly) && monthly > 0 ? monthly : 1000,
    autoShare: 0.8
  };
}

export function autoSyncEnabled(env: Record<string, string | undefined>): boolean {
  if (env.AUTO_SYNC === "0") return false;
  if (env.AUTO_SYNC === "1") return true;
  return env.VERCEL_ENV === "production";
}

export function isAutoSyncSeason(config: SeasonConfig | null, currentYear: number): boolean {
  return !!config && !config.closed && config.season <= currentYear && !isMockSeason(config.season);
}

export function monthKey(now: Date): string {
  return now.toISOString().slice(0, 7);
}

export function planAutoSync(input: {
  now: Date;
  state: SyncStateView | null;
  games: LiveGame[];
  callsThisMonth: number;
  settings: SyncSettings;
}): SyncPlan {
  const { now, state, games, callsThisMonth, settings } = input;
  const t = now.getTime();

  // The stored count is only trusted for the month it was read in.
  const remainingThisMonth =
    state?.lastFullAt && monthKey(state.lastFullAt) === monthKey(now) ? state.callsRemaining : null;

  if (state?.claimedAt && t - state.claimedAt.getTime() < settings.inFlightMs) {
    if (!state.finishedAt || state.finishedAt.getTime() < state.claimedAt.getTime()) {
      return { kind: "none", reason: "in_flight" };
    }
  }
  if (state?.lastErrorAt && t - state.lastErrorAt.getTime() < settings.errorBackoffMs) {
    return { kind: "none", reason: "backoff" };
  }
  if (
    callsThisMonth + CALLS_PER_ROUND > settings.monthlyCalls * settings.autoShare ||
    (remainingThisMonth != null && remainingThisMonth < settings.monthlyCalls * (1 - settings.autoShare))
  ) {
    return { kind: "none", reason: "budget" };
  }

  const due = (intervalMs: number) => !state?.lastFullAt || t - state.lastFullAt.getTime() >= intervalMs;
  if (games.some((g) => isInLiveWindow(g, now))) {
    return due(settings.liveIntervalMs) ? { kind: "live" } : { kind: "none", reason: "fresh" };
  }
  if (games.some((g) => !g.isComplete)) {
    return due(settings.idleIntervalMs) ? { kind: "full" } : { kind: "none", reason: "fresh" };
  }
  return { kind: "none", reason: "idle" };
}
