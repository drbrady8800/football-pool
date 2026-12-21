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
  // True only when Clerk had verified the address. Admin promotion needs this.
  emailVerified: boolean('email_verified').notNull().default(false),
  isAdmin: boolean('is_admin').notNull().default(false),
  clerkUserId: text('clerk_user_id').unique(),
  easyMode: boolean('easy_mode').notNull().default(false),
  // Hidden players (the secret "AI" entry) are filtered out of every read unless the viewer is in
  // HIDDEN_PLAYER_VIEWERS (lib/access.ts, db/utils/visibility.ts). Set it by hand in the database.
  isHidden: boolean('is_hidden').notNull().default(false),
}, (table) => [
  uniqueIndex('users_name_lower_uidx').on(sql`lower(btrim(${table.name}))`)
]);

export default users;
