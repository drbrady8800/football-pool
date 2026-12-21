import { listAdminPlayers } from "@/db/utils/pool-users";
import { currentSeason } from "@/lib/server/current-season";
import { canViewHiddenPlayers, withAdminView } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export const GET = withAdminView(async () => {
  try {
    return Response.json({ season: currentSeason(), players: await listAdminPlayers(currentSeason(), await canViewHiddenPlayers()) });
  } catch (error) {
    console.error("Listing players failed:", error);
    return Response.json({ error: "Couldn't load the players. Try again." }, { status: 500 });
  }
});
