import {
  pgTable,
  text,
  boolean,
  uuid,
  uniqueIndex
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// Names are unique ignoring case and outer spaces (lib/players.ts).
const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email').unique(),
  isAdmin: boolean('is_admin').notNull().default(false),
  clerkUserId: text('clerk_user_id').unique(),
  easyMode: boolean('easy_mode').notNull().default(false),
}, (table) => [
  uniqueIndex('users_name_lower_uidx').on(sql`lower(btrim(${table.name}))`)
]);

export default users;
