import { and, eq, exists, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import db from "@/db/db";
import pickSubmissions from "@/db/schema/pickSubmissions";

// The ONE rule for "this sheet is entered": a submission row exists. Every read of picks or
// tiebreaker guesses for scoring, standings, sharing or display goes through it, so a draft can
// never be counted. Use it as a where-condition on a query over picks, scorePredictions or users.
export function isSubmitted(userId: PgColumn | SQL, season: PgColumn | SQL | number): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(pickSubmissions)
      .where(and(eq(pickSubmissions.userId, userId as PgColumn), eq(pickSubmissions.season, season as PgColumn)))
  );
}

export async function hasSubmitted(userId: string, season: number): Promise<boolean> {
  const rows = await db
    .select({ id: pickSubmissions.id })
    .from(pickSubmissions)
    .where(and(eq(pickSubmissions.userId, userId), eq(pickSubmissions.season, season)))
    .limit(1);
  return rows.length > 0;
}

export type SheetStatus = "submitted" | "draft" | "none";
