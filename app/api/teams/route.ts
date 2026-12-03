import { updateTeams, ingestTeams } from "@/db/utils/ingest-teams"
import { errorMessage } from "@/lib/server/error-message";
import { withAdmin } from "@/lib/server/viewer";
import { parseSeasonParam } from "@/lib/server/season-param";

export const dynamic = 'force-dynamic';

export const POST = withAdmin(async (request: Request) => {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = parseSeasonParam(searchParams.get('year'));
    if (!parsed.ok) return parsed.response;
    const year = parsed.season;
    
    const message = await ingestTeams(year);
    
    return Response.json(
      { message },
      { status: 200 }
    );
    
  } catch (error) {
    return Response.json(
      { 
        error: 'Team ingestion failed',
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
    
    const message = await updateTeams(year);
    
    return Response.json(
      { message },
      { status: 200 }
    );
    
  } catch (error) {
    return Response.json(
      { 
        error: 'Team ingestion failed',
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});
