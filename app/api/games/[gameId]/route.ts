import { and, eq } from "drizzle-orm";

import db from "@/db/db";

import games from "@/db/schema/games";
import { errorMessage } from "@/lib/server/error-message";
import { withPublic } from "@/lib/server/viewer";
import { getBowlYear, isUuid } from "@/lib/utils";

export const dynamic = 'force-dynamic';

export const GET = withPublic(async (
  request: Request,
  { params }: { params: Promise<{ gameId: string }> }
) => {
  try {
    const { gameId } = await params;
    if (!isUuid(gameId)) {
      return Response.json({ error: 'Game not found' }, { status: 404 });
    }
    const { searchParams } = new URL(request.url);
    const yearParam = searchParams.get('year');
    const year = yearParam ? parseInt(yearParam, 10) : getBowlYear();
    
    if (isNaN(year)) {
      return Response.json(
        { error: 'Invalid year parameter' },
        { status: 400 }
      );
    }
    
    const game = await db.query.games.findFirst({
      where: and(eq(games.id, gameId), eq(games.season, year)),
      with: {
        homeTeam: true,
        awayTeam: true
      }
    });

    return Response.json(
      { games: game },
      { status: 200 }
    );

  } catch (error) {
    console.error('Error fetching game:', error);
    return Response.json(
      { 
        error: 'Getting game failed',
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});