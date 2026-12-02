import {
  pgTable,
  jsonb,
  timestamp,
  uuid
} from 'drizzle-orm/pg-core';

// Written only by the merge_players SQL function: what each merge moved and
// dropped. The app never reads it.
const playerMerges = pgTable('player_merges', {
  id: uuid('id').primaryKey().defaultRandom(),
  mergedAt: timestamp('merged_at').notNull().defaultNow(),
  detail: jsonb('detail').notNull()
});

export default playerMerges;
