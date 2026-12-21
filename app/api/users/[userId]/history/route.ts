import { and, eq } from "drizzle-orm";

import db from "@/db/db";
import pickSubmissions from "@/db/schema/pickSubmissions";
import users from "@/db/schema/users";
import { loadPicksWindow } from "@/db/utils/pick-lock";
import { getSeasonStandings } from "@/db/utils/season-standings";
import { rankByPoints } from "@/lib/scoring";
import type { SeasonHistory } from "@/lib/types";
import { errorMessage } from "@/lib/server/error-message";
import { visibleUsers, visibleUserId } from "@/db/utils/visibility";
import { canViewHiddenPlayers, withPublic } from "@/lib/server/viewer";
import { isUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const GET = withPublic(async (request: Request, { params }: { params: Promise<{ userId: string }> }) => {
  try {
    const { userId } = await params;
    if (!isUuid(userId)) return Response.json({ error: "That isn't a valid player id." }, { status: 400 });
    const canSeeHidden = await canViewHiddenPlayers();
    const user = await db.query.users.findFirst({ columns: { id: true }, where: and(eq(users.id, userId), visibleUsers(canSeeHidden)) });
    if (!user) return Response.json({ error: "That player isn't in the pool. Go back to the leaderboard." }, { status: 404 });

    const rows = await db
      .select({ season: pickSubmissions.season })
      .from(pickSubmissions)
      .where(and(eq(pickSubmissions.userId, userId), visibleUserId(pickSubmissions.userId, canSeeHidden)));
    const seasons = rows.map((r) => r.season).sort((a, b) => b - a);

    const history: SeasonHistory[] = [];
    for (const season of seasons) {
      const { started, standings } = await getSeasonStandings(season, canSeeHidden);
      const mine = standings.find((s) => s.userId === userId);
      if (!mine) continue;
      const rank = started ? rankByPoints(standings)[userId] : null;
      history.push({
        season,
        points: mine.points,
        rank: rank ? rank.rank : null,
        tied: rank ? rank.tied : false,
        players: standings.length,
        // Before the lock max points would show whether a player entered a tiebreaker guess.
        maxPoints: (await loadPicksWindow(season)).state === "locked" ? mine.maxPoints : null,
        predictionPoints: mine.predictionPoints
      });
    }
    return Response.json({ history });
  } catch (error) {
    console.error("Error fetching player history:", error);
    return Response.json({ error: "Couldn't load the history. Reload the page to try again.", details: errorMessage(error) }, { status: 500 });
  }
});
