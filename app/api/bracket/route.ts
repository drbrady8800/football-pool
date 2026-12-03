import { NextRequest } from "next/server";

import { loadPicksWindow } from "@/db/utils/pick-lock";
import { loadSeasonBracket } from "@/db/utils/season-bracket";
import { errorMessage } from "@/lib/server/error-message";
import { parseSeasonParam } from "@/lib/server/season-param";
import { withPublic } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

// The season's CFP bracket with real results; a season without one answers 200 with a reason.
export const GET = withPublic(async (request: NextRequest) => {
  const parsed = parseSeasonParam(request.nextUrl.searchParams.get("year"));
  if (!parsed.ok) return parsed.response;
  try {
    const [{ bracket, reason }, window] = await Promise.all([loadSeasonBracket(parsed.season), loadPicksWindow(parsed.season)]);
    return Response.json({ bracket, reason, window });
  } catch (error) {
    console.error("Error loading the bracket:", error);
    return Response.json({ error: "Couldn't load the bracket. Reload the page to try again.", details: errorMessage(error) }, { status: 500 });
  }
});
