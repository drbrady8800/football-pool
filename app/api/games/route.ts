import { eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";

import db from "@/db/db";
import games from "@/db/schema/games";
import { seasonTag } from "@/db/utils/season-standings";
import { ingestGames, updateGames } from "@/db/utils/ingest-games";
import { NoSeasonConfigError } from "@/config/seasons";
import { errorMessage } from "@/lib/server/error-message";
import { withAdmin, withPublic } from "@/lib/server/viewer";
import { getBowlYear } from "@/lib/utils";

export const dynamic = 'force-dynamic';

export const GET = withPublic(async (request: Request) => {
  try {
    const { searchParams } = new URL(request.url);
    const yearParam = searchParams.get('year');
    const year = yearParam ? parseInt(yearParam, 10) : getBowlYear();
    
    if (isNaN(year)) {
      return Response.json(
        { error: 'Invalid year parameter' },
        { status: 400 }
      );
    }
    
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
        error: 'Getting games failed',
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});

export const POST = withAdmin(async (request: Request) => {
  try {
    const { searchParams } = new URL(request.url);
    const yearParam = searchParams.get('year');
    const year = yearParam ? parseInt(yearParam, 10) : getBowlYear();
    
    if (isNaN(year)) {
      return Response.json(
        { error: 'Invalid year parameter' },
        { status: 400 }
      );
    }
    
    const report = await ingestGames({ year: year });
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
    const yearParam = searchParams.get('year');
    const year = yearParam ? parseInt(yearParam, 10) : getBowlYear();
    
    if (isNaN(year)) {
      return Response.json(
        { error: 'Invalid year parameter' },
        { status: 400 }
      );
    }
    
    const report = await updateGames({ year: year });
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
