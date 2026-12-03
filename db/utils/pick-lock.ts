import { eq, min } from "drizzle-orm";

import db from "@/db/db";
import games from "@/db/schema/games";
import { picksWindow, type PicksWindow } from "@/lib/pick-lock";

// One query: the season's earliest kickoff, read as a UTC Date by Drizzle (never compared in SQL).
export async function loadPicksWindow(season: number, now: Date = new Date()): Promise<PicksWindow> {
  const [row] = await db.select({ first: min(games.gameDate) }).from(games).where(eq(games.season, season));
  return picksWindow(season, row?.first ? [{ gameDate: row.first }] : [], now);
}
