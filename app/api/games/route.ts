import { eq } from "drizzle-orm";

import db from "@/db/db";
import games from "@/db/schema/games";
import { ingestGames, updateGames } from "@/db/utils/ingest-games";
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
    
    const message = await ingestGames({ year: year });

    return Response.json(
      { message },
      { status: 200 }
    );

  } catch (error) {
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
    
    const message = await updateGames({ year: year });

    return Response.json(
      { message },
      { status: 200 }
    );

  } catch (error) {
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
