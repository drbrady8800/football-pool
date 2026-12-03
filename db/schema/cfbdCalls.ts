import { pgTable, integer, text } from 'drizzle-orm/pg-core';

// CFBD calls made per UTC month (month is YYYY-MM).
const cfbdCalls = pgTable('cfbd_calls', {
  month: text('month').primaryKey(),
  calls: integer('calls').notNull().default(0)
});

export default cfbdCalls;
