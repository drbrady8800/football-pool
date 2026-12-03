import { pgTable, integer, timestamp, text } from 'drizzle-orm/pg-core';
import type { InferSelectModel } from 'drizzle-orm';

// One row per season: who is syncing now and when each kind of sync last ran.
const syncState = pgTable('sync_state', {
  season: integer('season').primaryKey(),
  claimedAt: timestamp('claimed_at'),
  finishedAt: timestamp('finished_at'),
  lastLiveAt: timestamp('last_live_at'),
  lastFullAt: timestamp('last_full_at'),
  lastErrorAt: timestamp('last_error_at'),
  lastError: text('last_error'),
  cfbdCallsRemaining: integer('cfbd_calls_remaining')
});

export type SyncStateRow = InferSelectModel<typeof syncState>;

export default syncState;
