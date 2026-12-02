import { updateTeams, ingestTeams } from "@/db/utils/ingest-teams"
import { errorMessage } from "@/lib/server/error-message";
import { withAdmin } from "@/lib/server/viewer";
import { getBowlYear } from "@/lib/utils";

export const dynamic = 'force-dynamic';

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
    const yearParam = searchParams.get('year');
    const year = yearParam ? parseInt(yearParam, 10) : getBowlYear();
    
    if (isNaN(year)) {
      return Response.json(
        { error: 'Invalid year parameter' },
        { status: 400 }
      );
    }
    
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
