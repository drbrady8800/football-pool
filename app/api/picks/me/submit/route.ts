import { after, NextRequest } from "next/server";

import { sendPickReceipt } from "@/db/utils/pick-receipt";
import { PickSubmitError, submitPickSheet } from "@/db/utils/pick-sheet";
import { pickSaveMessage } from "@/lib/pick-sheet";
import { parseSeasonParam } from "@/lib/server/season-param";
import { withUser } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

// Makes the signed-in player's saved draft final. The player is never named by the request.
export const POST = withUser(async (request: NextRequest, _context: unknown, user) => {
  const parsed = parseSeasonParam(request.nextUrl.searchParams.get("year"));
  if (!parsed.ok) return parsed.response;
  try {
    const sheet = await submitPickSheet(user.id, parsed.season);
    // The receipt goes out after the response; a failed email never affects the submit.
    after(() => sendPickReceipt(user.id, parsed.season));
    return Response.json({ sheet });
  } catch (error) {
    if (error instanceof PickSubmitError) {
      const status = error.code === "incomplete" ? 422 : 409;
      return Response.json(
        { error: pickSaveMessage(error.code), code: error.code, ...(error.missing ? { missing: error.missing } : {}) },
        { status }
      );
    }
    console.error("Error submitting your picks:", error);
    return Response.json({ error: "Couldn't submit your picks. Try again." }, { status: 500 });
  }
});
