import { revalidateTag } from "next/cache";
import { NextRequest } from "next/server";
import { eq, and } from "drizzle-orm";

import db from "@/db/db";
import picks from "@/db/schema/picks";
import { NoSeasonConfigError } from "@/config/seasons";
import { publicUserColumns } from "@/db/types";
import { seasonTag } from "@/db/utils/season-standings";
import { ingestPicks } from "@/db/utils/ingest-picks";
import { PicksImportError } from "@/lib/picks-import";
import { errorMessage } from "@/lib/server/error-message";
import { withAdmin, withPublic } from "@/lib/server/viewer";
import { getBowlYear, isUuid } from "@/lib/utils";

export const dynamic = 'force-dynamic';

export const GET = withPublic(async (request: NextRequest) => {
  try {
    const searchParams = request.nextUrl.searchParams;
    const yearParam = searchParams.get('year');
    const year = yearParam ? parseInt(yearParam, 10) : getBowlYear();
    
    if (isNaN(year)) {
      return Response.json(
        { error: 'Invalid year parameter' },
        { status: 400 }
      );
    }

    for (const key of ['userId', 'gameId']) {
      const value = searchParams.get(key);
      if (value !== null && !isUuid(value)) {
        return Response.json(
          { error: `Invalid ${key} parameter` },
          { status: 400 }
        );
      }
    }

    // Build conditions array starting with the base condition
    const conditions = [eq(picks.season, year)];
    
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
    
    return Response.json(
      { picks: result },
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
    const report = await ingestPicks({ year: year, csvContent: text });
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
