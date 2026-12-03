import {
  pgTable,
  integer,
  timestamp,
  boolean,
  text,
  uuid,
  check,
  uniqueIndex
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import teams from "@/db/schema/teams";

// cfpSlot is the game's place in the bracket (lib/cfp.ts: 1-4 first round,
// 5-8 quarterfinals, 9-10 semifinals, 11 championship); the round follows from
// it. pointValue is written when a row is inserted or given its slot and never
// recomputed, so a value edited in the DB survives syncs.
const games = pgTable('games', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name'),
  homeTeamId: uuid('home_team_id').references(() => teams.id),
  awayTeamId: uuid('away_team_id').references(() => teams.id),
  gameDate: timestamp('game_date').notNull(),
  winningTeamId: uuid('winning_team_id').references(() => teams.id),
  homeTeamScore: integer('home_team_score'),
  awayTeamScore: integer('away_team_score'),
  isComplete: boolean('is_complete').notNull().default(false),
  season: integer('season').notNull(),
  cfpSlot: integer('cfp_slot'),
  pointValue: integer('point_value').notNull().default(1),
  // Last scoreboard status; isComplete stays the only "final" scoring trusts.
  liveStatus: text('live_status', { enum: ['scheduled', 'in_progress', 'completed'] }),
  period: integer('period'),
  clock: text('clock')
}, (table) => [
  uniqueIndex('games_season_cfp_slot_uidx').on(table.season, table.cfpSlot),
  check('games_cfp_slot_range', sql`${table.cfpSlot} between 1 and 11`),
  check('games_live_status_valid', sql`${table.liveStatus} in ('scheduled', 'in_progress', 'completed')`)
]);

export default games;
