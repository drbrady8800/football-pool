import { eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";

import db from "@/db/db";
import games from "@/db/schema/games";
import { seasonTag } from "@/db/utils/season-standings";
import { ingestGames, updateGames } from "@/db/utils/ingest-games";
import { recordAdminSync } from "@/db/utils/auto-sync";
import { NoSeasonConfigError } from "@/config/seasons";
import { errorMessage } from "@/lib/server/error-message";
import { withAdmin, withPublic } from "@/lib/server/viewer";
import { parseSeasonParam } from "@/lib/server/season-param";

export const dynamic = 'force-dynamic';

export const GET = withPublic(async (request: Request) => {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = parseSeasonParam(searchParams.get('year'));
    if (!parsed.ok) return parsed.response;
    const year = parsed.season;
    
    const gamesResult = await db.query.games.findMany({
      where: eq(games.season, year),
      with: {
        homeTeam: true,
        awayTeam: true
      }
    });
    
    return Response.json(
      { games: gamesResult },
      { status: 200 }
    );
    
  } catch (error) {
    console.error('Error fetching games:', error);
    return Response.json(
      { 
        error: "Couldn't load the games. Reload the page to try again.",
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});

export const POST = withAdmin(async (request: Request) => {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = parseSeasonParam(searchParams.get('year'));
    if (!parsed.ok) return parsed.response;
    const year = parsed.season;
    
    let report;
    try {
      report = await ingestGames({ year: year });
    } catch (error) {
      if (!(error instanceof NoSeasonConfigError)) await recordAdminSync(year, false, error);
      throw error;
    }
    await recordAdminSync(year, true);
    revalidateTag(seasonTag(year), { expire: 0 });

    // message stays top-level for an admin tab loaded before this deploy
    return Response.json(
      { message: report.message, report },
      { status: 200 }
    );

  } catch (error) {
    if (error instanceof NoSeasonConfigError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error('Error during game ingestion:', error);
    return Response.json(
      { 
        error: 'Game ingestion failed',
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});

export const PUT = withAdmin(async (request: Request) => {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = parseSeasonParam(searchParams.get('year'));
    if (!parsed.ok) return parsed.response;
    const year = parsed.season;
    
    let report;
    try {
      report = await updateGames({ year: year });
    } catch (error) {
      if (!(error instanceof NoSeasonConfigError)) await recordAdminSync(year, false, error);
      throw error;
    }
    await recordAdminSync(year, true);
    revalidateTag(seasonTag(year), { expire: 0 });

    // message stays top-level for an admin tab loaded before this deploy
    return Response.json(
      { message: report.message, report },
      { status: 200 }
    );

  } catch (error) {
    if (error instanceof NoSeasonConfigError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error('Error during game ingestion:', error);
    return Response.json(
      { 
        error: 'Game ingestion failed',
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});
