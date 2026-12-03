import { and, eq } from "drizzle-orm";

import db from "@/db/db";

import games from "@/db/schema/games";
import { errorMessage } from "@/lib/server/error-message";
import { withPublic } from "@/lib/server/viewer";
import { isUuid } from "@/lib/utils";
import { parseSeasonParam } from "@/lib/server/season-param";

export const dynamic = 'force-dynamic';

export const GET = withPublic(async (
  request: Request,
  { params }: { params: Promise<{ gameId: string }> }
) => {
  try {
    const { gameId } = await params;
    if (!isUuid(gameId)) {
      return Response.json({ error: "That game isn't on the schedule. Go back to the games." }, { status: 404 });
    }
    const { searchParams } = new URL(request.url);
    const parsed = parseSeasonParam(searchParams.get('year'));
    if (!parsed.ok) return parsed.response;
    const year = parsed.season;
    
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
        error: "Couldn't load this game. Reload the page to try again.",
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});