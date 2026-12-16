import { getSyncStatus } from "@/db/utils/auto-sync";
import { withAdminView } from "@/lib/server/viewer";
import { parseSeasonParam } from "@/lib/server/season-param";

export const dynamic = "force-dynamic";

export const GET = withAdminView(async (request: Request) => {
  try {
    const parsed = parseSeasonParam(new URL(request.url).searchParams.get("year"));
    if (!parsed.ok) return parsed.response;
    return Response.json({ status: await getSyncStatus(parsed.season) });
  } catch (error) {
    console.error("Reading the sync status failed:", error);
    return Response.json({ error: "Couldn't load the sync status. Try again." }, { status: 500 });
  }
});
