import {
  pgTable,
  integer,
  text,
  uuid,
  check,
  uniqueIndex
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import users from "@/db/schema/users";


const scorePredictions = pgTable('scorePredictions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  season: integer('season').notNull(),
  score: integer('score').notNull(),
  source: text('source', { enum: ['csv', 'site'] }).notNull().default('csv')
}, (table) => [
  uniqueIndex('score_predictions_user_season_uidx').on(table.userId, table.season),
  check('score_predictions_source_valid', sql`${table.source} in ('csv', 'site')`)
]);

export default scorePredictions;
