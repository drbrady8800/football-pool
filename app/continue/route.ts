import { NextRequest, NextResponse } from "next/server";

import { hasSubmitted } from "@/db/utils/submissions";
import { loadPicksWindow } from "@/db/utils/pick-lock";
import { nextAfterSignIn, safeReturnPath } from "@/lib/access";
import { currentSeason } from "@/lib/server/current-season";
import { getViewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

// Where to go after signing in or choosing a player: the picks page for someone who has not submitted picks in
// an open season, else back where they were. Reached only from Clerk's redirect and ChoosePlayer.
export async function GET(request: NextRequest) {
  const to = request.nextUrl.searchParams.get("to");
  let target = safeReturnPath(to);
  try {
    const viewer = await getViewer();
    if (viewer.state === "player") {
      const season = currentSeason();
      const [window, hasPicks] = await Promise.all([loadPicksWindow(season), hasSubmitted(viewer.user.id, season)]);
      target = nextAfterSignIn({ to, window, hasPicks });
    }
  } catch (error) {
    console.error("Error choosing where to go after sign-in:", error);
  }
  const response = NextResponse.redirect(new URL(target, request.url), 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
