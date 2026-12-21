import { eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { NextRequest } from "next/server";

import { getSeasonConfig } from "@/config/seasons";
import db from "@/db/db";
import syncState from "@/db/schema/syncState";
import { syncIfStale } from "@/db/utils/auto-sync";
import { getScoreboardSnapshot } from "@/db/utils/scoreboard";
import { seasonTag } from "@/db/utils/season-standings";
import { autoSyncEnabled, isAutoSyncSeason } from "@/lib/auto-sync";
import type { Scoreboard } from "@/lib/scoreboard";
import { parseSeasonParam } from "@/lib/server/season-param";
import { canViewHiddenPlayers, withPublic } from "@/lib/server/viewer";
import { getBowlYear } from "@/lib/utils";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export const GET = withPublic(async (request: NextRequest) => {
  const parsed = parseSeasonParam(request.nextUrl.searchParams.get("year"));
  if (!parsed.ok) return parsed.response;
  const season = parsed.season;

  try {
    if (autoSyncEnabled(process.env) && isAutoSyncSeason(getSeasonConfig(season), getBowlYear())) {
      const outcome = await syncIfStale(season);
      if (outcome.wrote) revalidateTag(seasonTag(season), { expire: 0 });
    }
    const snapshot = await getScoreboardSnapshot(season, await canViewHiddenPlayers());
    const [state] = await db.select({ lastFullAt: syncState.lastFullAt }).from(syncState).where(eq(syncState.season, season));
    const scoreboard: Scoreboard = { ...snapshot, updatedAt: state?.lastFullAt?.toISOString() ?? null };
    return Response.json({ scoreboard }, { headers: NO_STORE });
  } catch (error) {
    console.error("Error loading the scoreboard:", error);
    return Response.json(
      { error: "Live scores couldn't load. They'll try again shortly." },
      { status: 500, headers: NO_STORE }
    );
  }
});
