import { NextRequest } from "next/server";

import { loadPickSheet, PickSaveError, savePickSheet } from "@/db/utils/pick-sheet";
import { parsePickSaveBody, pickSaveMessage } from "@/lib/pick-sheet";
import { errorMessage } from "@/lib/server/error-message";
import { parseSeasonParam } from "@/lib/server/season-param";
import { withUser } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

// The signed-in player's own sheet; the player is never named by the request.
export const GET = withUser(async (request: NextRequest, _context: unknown, user) => {
  const parsed = parseSeasonParam(request.nextUrl.searchParams.get("year"));
  if (!parsed.ok) return parsed.response;
  try {
    return Response.json({ sheet: await loadPickSheet(user.id, parsed.season) });
  } catch (error) {
    console.error("Error loading your picks:", error);
    return Response.json({ error: "Couldn't load your picks", details: errorMessage(error) }, { status: 500 });
  }
});

export const PUT = withUser(async (request: NextRequest, _context: unknown, user) => {
  const parsed = parseSeasonParam(request.nextUrl.searchParams.get("year"));
  if (!parsed.ok) return parsed.response;
  let raw: unknown = null;
  try {
    raw = await request.json();
  } catch {
    raw = null;
  }
  const body = parsePickSaveBody(raw);
  if (!body) {
    const scoreOnly = typeof raw === "object" && raw !== null && "score" in raw && !("choices" in raw);
    const code = scoreOnly ? "bad_score" : "bad_request";
    return Response.json({ error: pickSaveMessage(code), code }, { status: 400 });
  }
  try {
    return Response.json(await savePickSheet(user.id, parsed.season, body));
  } catch (error) {
    if (error instanceof PickSaveError) {
      const status = error.code === "locked" || error.code === "not_open" ? 409 : 400;
      return Response.json({ error: pickSaveMessage(error.code), code: error.code, ...(error.gameId ? { gameId: error.gameId } : {}) }, { status });
    }
    console.error("Error saving your picks:", error);
    return Response.json({ error: "Couldn't save your picks", details: errorMessage(error) }, { status: 500 });
  }
});
