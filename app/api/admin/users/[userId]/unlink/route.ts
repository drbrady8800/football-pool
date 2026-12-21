import { unlinkPlayer } from "@/db/utils/pool-users";
import { withAdmin } from "@/lib/server/viewer";
import { isUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const POST = withAdmin(async (
  _request: Request,
  { params }: { params: Promise<{ userId: string }> },
  admin
) => {
  const { userId } = await params;
  if (!isUuid(userId)) {
    return Response.json({ error: "That isn't a valid player id." }, { status: 400 });
  }
  try {
    if (!(await unlinkPlayer(userId, admin.canSeeHidden === true))) {
      return Response.json({ error: "That player no longer exists." }, { status: 404 });
    }
    return Response.json({ message: "Player unlinked" });
  } catch (error) {
    console.error("Unlinking a player failed:", error);
    return Response.json({ error: "Couldn't unlink the player. Try again." }, { status: 500 });
  }
});
