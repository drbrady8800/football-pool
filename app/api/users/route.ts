import { and, eq, exists } from "drizzle-orm";

import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import { publicUserColumns } from "@/db/types";
import { errorMessage } from "@/lib/server/error-message";
import { withPublic } from "@/lib/server/viewer";
import { getBowlYear } from "@/lib/utils";

export const dynamic = 'force-dynamic';

// Players of a season are derived: everyone with a pick on one of its games.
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

    const users = await db.query.users.findMany({
      columns: publicUserColumns,
      where: (users) => exists(
        db.select({ one: picks.id })
          .from(picks)
          .innerJoin(games, eq(picks.gameId, games.id))
          .where(and(eq(picks.userId, users.id), eq(games.season, year)))
      ),
      orderBy: (users, { asc }) => [asc(users.name)]
    });

    return Response.json(
      { users },
      { status: 200 }
    );

  } catch (error) {
    console.error('Error fetching users:', error);
    return Response.json(
      { 
        error: 'Getting users failed',
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});
