import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { hasSubmitted } from "@/db/utils/submissions";
import { loadPicksWindow } from "@/db/utils/pick-lock";
import { findPoolUserByClerkId } from "@/db/utils/pool-users";
import { isAdminEmail, PICK_GATE_OPEN_PATH, pickGateRedirect, type Viewer } from "@/lib/access";
import { currentSeason } from "@/lib/server/current-season";

const parties = process.env.CLERK_AUTHORIZED_PARTIES?.split(",").map((s) => s.trim()).filter(Boolean);

// A path whose last segment has an extension, or Next's own files: never a page.
const STATIC_PATH = /^\/_next(\/|$)|\/[^/]*\.[^/]+$/;

// The pick gate: while the current season's picks are open, a signed-in person goes to
// /welcome until they choose a player, then to /picks until they submit. Page GETs only;
// admins and signed-out visitors pass. Any lookup error lets the request through.
export default clerkMiddleware(
  async (auth, req) => {
    if (req.method !== "GET" && req.method !== "HEAD") return;
    const { pathname, searchParams } = req.nextUrl;
    if (STATIC_PATH.test(pathname) || PICK_GATE_OPEN_PATH.test(pathname)) return;
    const { userId } = await auth();
    if (!userId) return;

    let target: string | null;
    try {
      const user = await findPoolUserByClerkId(userId);
      // ADMIN_EMAILS counts even before getViewer has promoted the player.
      if (user && (user.isAdmin || isAdminEmail(user.email, process.env.ADMIN_EMAILS))) return;
      const window = await loadPicksWindow(currentSeason());
      if (window.state !== "open") return;
      const viewer: Viewer = user ? { state: "player", user } : { state: "unlinked", clerkUserId: userId };
      const year = searchParams.get("year");
      const gate = (submitted: boolean) => pickGateRedirect({ pathname, year, viewer, window, submitted });
      // Ask about the sheet only when it would change the answer.
      const unsubmitted = gate(false);
      target = unsubmitted && user ? gate(await hasSubmitted(user.id, window.season)) : unsubmitted;
    } catch (error) {
      console.error("Pick gate check failed; letting the request through:", error);
      return;
    }
    if (!target) return;
    const res = NextResponse.redirect(new URL(target, req.url), 307);
    res.headers.set("Cache-Control", "no-store");
    return res;
  },
  parties?.length ? { authorizedParties: parties } : {}
);

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)"
  ]
};
