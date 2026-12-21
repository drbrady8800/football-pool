import { and, eq, notExists, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import db from "@/db/db";
import users from "@/db/schema/users";

// The ONE query-level rule for hidden players (users.is_hidden). Every read of users, picks,
// scorePredictions or pickSubmissions that leaves the server for a viewer goes through one of these
// two conditions, with `canSeeHidden` from canViewHiddenPlayers() (lib/server/viewer.ts). Both return
// undefined when the viewer may see everyone, so they drop straight into and(...) or where(...).

// A condition on the users table itself.
export function visibleUsers(canSeeHidden: boolean, table: { isHidden: PgColumn } = users): SQL | undefined {
  return canSeeHidden ? undefined : eq(table.isHidden, false);
}

// A condition on a table that points at a player (picks.userId, scorePredictions.userId, pickSubmissions.userId).
export function visibleUserId(userId: PgColumn | SQL, canSeeHidden: boolean): SQL | undefined {
  if (canSeeHidden) return undefined;
  return notExists(
    db
      .select({ one: sql`1` })
      .from(users)
      .where(and(eq(users.id, userId as PgColumn), eq(users.isHidden, true)))
  );
}

// True when the player exists and is hidden. For routes that take a player id from the request.
export async function isHiddenPlayer(id: string): Promise<boolean> {
  const rows = await db.select({ id: users.id }).from(users).where(and(eq(users.id, id), eq(users.isHidden, true))).limit(1);
  return rows.length > 0;
}
