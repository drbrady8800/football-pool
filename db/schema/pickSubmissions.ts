import { pgTable, integer, text, timestamp, uuid, check, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import users from "@/db/schema/users";

// A player's sheet for a season counts only when it has a row here. Picks and the tiebreaker
// without one are a private draft: not scored, not shown, not in any standings.
const pickSubmissions = pgTable('pick_submissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  season: integer('season').notNull(),
  submittedAt: timestamp('submitted_at').notNull().defaultNow(),
  source: text('source', { enum: ['csv', 'site'] }).notNull(),
  receiptSentAt: timestamp('receipt_sent_at') // set when the receipt email was accepted for delivery
}, (table) => [
  uniqueIndex('pick_submissions_user_season_uidx').on(table.userId, table.season),
  check('pick_submissions_source_valid', sql`${table.source} in ('csv', 'site')`)
]);

export default pickSubmissions;
