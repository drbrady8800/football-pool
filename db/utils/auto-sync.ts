import { eq, sql } from "drizzle-orm";

import db from "@/db/db";
import cfbdCalls from "@/db/schema/cfbdCalls";
import games from "@/db/schema/games";
import syncState from "@/db/schema/syncState";
import { syncSeasonGames } from "@/db/utils/ingest-games";
import { getSeasonConfig } from "@/config/seasons";
import {
  autoSyncEnabled,
  isAutoSyncSeason,
  monthKey,
  planAutoSync,
  readSyncSettings,
  type SyncStateView
} from "@/lib/auto-sync";
import { errorMessage } from "@/lib/server/error-message";
import { getBowlYear } from "@/lib/utils";

export type SyncOutcome = { ran: "live" | "full" | null; reason?: string; wrote: boolean };
export type SyncStatus = {
  enabled: boolean;
  lastLiveAt: string | null;
  lastFullAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  callsThisMonth: number;
  autoLimit: number;
  callsRemaining: number | null;
};

const MAX_ERROR_LENGTH = 300;

async function readCalls(now: Date): Promise<number> {
  const [row] = await db.select({ calls: cfbdCalls.calls }).from(cfbdCalls).where(eq(cfbdCalls.month, monthKey(now)));
  return row?.calls ?? 0;
}

async function countCall(now: Date): Promise<void> {
  await db
    .insert(cfbdCalls)
    .values({ month: monthKey(now), calls: 1 })
    .onConflictDoUpdate({ target: cfbdCalls.month, set: { calls: sql`${cfbdCalls.calls} + 1` } });
}

function errorText(error: unknown): string {
  return errorMessage(error).slice(0, MAX_ERROR_LENGTH);
}

// Runs a games sync for the open season when one is due. At most one instance
// wins the claim for a given state, so a crowd of visitors makes one CFBD call.
// Never throws: a failure is recorded on the state row and returned.
export async function syncIfStale(season: number, now: Date = new Date()): Promise<SyncOutcome> {
  try {
    if (!autoSyncEnabled(process.env) || !isAutoSyncSeason(getSeasonConfig(season), getBowlYear())) {
      return { ran: null, reason: "off", wrote: false };
    }
    const settings = readSyncSettings(process.env);

    const [state] = await db.select().from(syncState).where(eq(syncState.season, season));
    const seasonGames = await db
      .select({ gameDate: games.gameDate, isComplete: games.isComplete })
      .from(games)
      .where(eq(games.season, season));
    const callsThisMonth = await readCalls(now);
    const view: SyncStateView | null = state ? { ...state, callsRemaining: state.cfbdCallsRemaining } : null;
    const plan = planAutoSync({ now, state: view, games: seasonGames, callsThisMonth, settings });
    if (plan.kind === "none") return { ran: null, reason: plan.reason, wrote: false };

    // One statement: only the instance that saw the same claimed_at gets the row back.
    // claimed_at is set from the JS clock (ms) so the next reader compares it exactly.
    const seen = state?.claimedAt ? state.claimedAt.toISOString() : null;
    const claimedNow = now.toISOString();
    const claim = await db.execute(sql`
      INSERT INTO sync_state (season, claimed_at) VALUES (${season}, ${claimedNow}::timestamp)
      ON CONFLICT (season) DO UPDATE SET claimed_at = ${claimedNow}::timestamp
      WHERE sync_state.claimed_at IS NOT DISTINCT FROM ${seen}::timestamp
      RETURNING season`);
    if (claim.rows.length === 0) return { ran: null, reason: "busy", wrote: false };

    await countCall(now);
    try {
      const run = await syncSeasonGames({ year: season, now });
      const finished = new Date();
      await db
        .update(syncState)
        .set({
          finishedAt: finished,
          lastFullAt: now,
          ...(plan.kind === "live" ? { lastLiveAt: now } : {}),
          ...(run.callsRemaining !== null ? { cfbdCallsRemaining: run.callsRemaining } : {}),
          lastError: null
        })
        .where(eq(syncState.season, season));
      return { ran: plan.kind, wrote: run.changed > 0 };
    } catch (error) {
      console.error("Auto-sync failed:", errorText(error));
      await db
        .update(syncState)
        .set({ lastError: errorText(error), lastErrorAt: new Date(), finishedAt: new Date() })
        .where(eq(syncState.season, season));
      return { ran: null, reason: "error", wrote: false };
    }
  } catch (error) {
    console.error("Auto-sync could not start:", errorText(error));
    return { ran: null, reason: "error", wrote: false };
  }
}

// The admin Ingest/Update Games buttons make one CFBD call too: count it and
// record it so auto-sync does not repeat a fresh run.
export async function recordAdminSync(season: number, ok: boolean, error?: unknown): Promise<void> {
  try {
    const now = new Date();
    await countCall(now);
    const set = ok
      ? { lastFullAt: now, lastError: null, cfbdCallsRemaining: null }
      : { lastError: errorText(error), lastErrorAt: now };
    await db
      .insert(syncState)
      .values({ season, ...set })
      .onConflictDoUpdate({ target: syncState.season, set });
  } catch (e) {
    console.error("Recording the admin sync failed:", errorText(e));
  }
}

export async function getSyncStatus(season: number): Promise<SyncStatus> {
  const settings = readSyncSettings(process.env);
  const [state] = await db.select().from(syncState).where(eq(syncState.season, season));
  const callsThisMonth = await readCalls(new Date());
  const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
  return {
    enabled: autoSyncEnabled(process.env),
    lastLiveAt: iso(state?.lastLiveAt),
    lastFullAt: iso(state?.lastFullAt),
    lastError: state?.lastError ?? null,
    lastErrorAt: iso(state?.lastErrorAt),
    callsThisMonth,
    autoLimit: Math.floor(settings.monthlyCalls * settings.autoShare),
    callsRemaining: state?.cfbdCallsRemaining ?? null
  };
}
