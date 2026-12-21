import { and, eq, exists } from "drizzle-orm";

import db from "@/db/db";
import pickSubmissions from "@/db/schema/pickSubmissions";
import { publicUserColumns } from "@/db/types";
import { errorMessage } from "@/lib/server/error-message";
import { visibleUsers } from "@/db/utils/visibility";
import { canViewHiddenPlayers, withPublic } from "@/lib/server/viewer";
import { parseSeasonParam } from "@/lib/server/season-param";

export const dynamic = 'force-dynamic';

// Players of a season are derived: everyone who submitted a sheet for it (drafts are not entered).
export const GET = withPublic(async (request: Request) => {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = parseSeasonParam(searchParams.get('year'));
    if (!parsed.ok) return parsed.response;
    const year = parsed.season;

    const canSeeHidden = await canViewHiddenPlayers();
    const users = await db.query.users.findMany({
      columns: publicUserColumns,
      where: (users) => and(
        exists(
          db.select({ one: pickSubmissions.id })
            .from(pickSubmissions)
            .where(and(eq(pickSubmissions.userId, users.id), eq(pickSubmissions.season, year)))
        ),
        visibleUsers(canSeeHidden, users)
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
        error: "Couldn't load the players. Reload the page to try again.",
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});
