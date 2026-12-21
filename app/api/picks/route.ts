import { revalidateTag } from "next/cache";
import { NextRequest } from "next/server";
import { eq, and } from "drizzle-orm";

import db from "@/db/db";
import picks from "@/db/schema/picks";
import { NoSeasonConfigError } from "@/config/seasons";
import { publicUserColumns } from "@/db/types";
import { seasonTag } from "@/db/utils/season-standings";
import { isSubmitted } from "@/db/utils/submissions";
import { ingestPicks } from "@/db/utils/ingest-picks";
import { PicksImportError } from "@/lib/picks-import";
import { errorMessage } from "@/lib/server/error-message";
import { visibleUserId } from "@/db/utils/visibility";
import { canViewHiddenPlayers, getViewer, withAdmin, withPublic } from "@/lib/server/viewer";
import { loadPicksWindow } from "@/db/utils/pick-lock";
import { canSeePicks } from "@/lib/pick-lock";
import { isUuid } from "@/lib/utils";
import { parseSeasonParam } from "@/lib/server/season-param";

export const dynamic = 'force-dynamic';

export const GET = withPublic(async (request: NextRequest) => {
  try {
    const searchParams = request.nextUrl.searchParams;
    const parsed = parseSeasonParam(searchParams.get('year'));
    if (!parsed.ok) return parsed.response;
    const year = parsed.season;

    for (const key of ['userId', 'gameId']) {
      const value = searchParams.get(key);
      if (value !== null && !isUuid(value)) {
        return Response.json(
          { error: `Invalid ${key} parameter` },
          { status: 400 }
        );
      }
    }

    // Before the lock nobody sees anyone else's picks (admins included).
    const viewer = await getViewer();
    const viewerId = viewer.state === 'player' ? viewer.user.id : null;
    const window = await loadPicksWindow(year);
    const wantedUser = searchParams.get('userId');
    if (wantedUser !== null && !canSeePicks(window, viewerId, wantedUser)) {
      return Response.json({ picks: [], hidden: true, window }, { status: 200 });
    }

    // Build conditions array starting with the base condition
    // Drafts are private: only submitted sheets are ever listed.
    // Hidden players' picks are filtered in the query, so they leave no trace in the response.
    const canSeeHidden = await canViewHiddenPlayers();
    const conditions = [eq(picks.season, year), isSubmitted(picks.userId, picks.season), visibleUserId(picks.userId, canSeeHidden)];
    
    // Add additional conditions based on search params
    if (searchParams.has('userId')) {
      conditions.push(eq(picks.userId, searchParams.get('userId')!));
    }
    
    if (searchParams.has('gameId')) {
      conditions.push(eq(picks.gameId, searchParams.get('gameId')!));
    }

    const result = await db.query.picks.findMany({
      where: and(...conditions),
      with: {
        game: {
          with: {
            homeTeam: true,
            awayTeam: true,
          },
        },
        winningTeam: true,
        losingTeam: true,
        user: { columns: publicUserColumns },
      },
    });
    
    const visible = result.filter((pick) => canSeePicks(window, viewerId, pick.userId));
    return Response.json(
      { picks: visible, hidden: visible.length < result.length, window },
      { status: 200 }
    );
    
  } catch (error) {
    return Response.json(
      { 
        error: 'Pick ingestion failed',
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});

export const POST = withAdmin(async (request: Request, _context: unknown, user) => {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = parseSeasonParam(searchParams.get('year'));
    if (!parsed.ok) return parsed.response;
    const year = parsed.season;
    
    const formData = await request.formData();
    const file = formData.get('file') as File;
    
    if (!file) {
      return Response.json(
        { 
          error: 'File upload failed',
          details: 'No file was provided'
        },
        { status: 400 }
      );
    }

    // Convert the file to text
    const text = await file.text();
    const report = await ingestPicks({ year: year, csvContent: text, canSeeHidden: user.canSeeHidden === true });
    revalidateTag(seasonTag(year), { expire: 0 });
    
    return Response.json(
      { message: report.message, report },
      { status: 200 }
    );
    
  } catch (error) {
    if (error instanceof PicksImportError || error instanceof NoSeasonConfigError) {
      return Response.json(
        { error: 'Picks not imported', details: error.message },
        { status: 400 }
      );
    }
    return Response.json(
      { 
        error: 'Pick ingestion failed',
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});
