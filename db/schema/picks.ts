import {
  pgTable,
  integer,
  text,
  timestamp,
  uuid,
  check,
  uniqueIndex
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import games from "@/db/schema/games";
import teams from "@/db/schema/teams";
import users from "@/db/schema/users";

const picks = pgTable('picks', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  gameId: uuid('game_id').references(() => games.id).notNull(),
  winningTeamId: uuid('winning_team_id').references(() => teams.id).notNull(),
  losingTeamId: uuid('losing_team_id').references(() => teams.id).notNull(),
  pointsEarned: integer('points_earned'),
  submittedAt: timestamp('submitted_at').notNull().defaultNow(),
  season: integer('season').notNull(),
  source: text('source', { enum: ['csv', 'site'] }).notNull().default('csv')
}, (table) => [
  uniqueIndex('picks_user_game_uidx').on(table.userId, table.gameId),
  check('picks_source_valid', sql`${table.source} in ('csv', 'site')`)
]);

export default picks;
