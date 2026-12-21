import { revalidateTag } from "next/cache";

import { MergeError, previewMerge, mergePlayers, type MergeConfirm } from "@/db/utils/merge-players";
import { seasonTag } from "@/db/utils/season-standings";
import { isHiddenPlayer } from "@/db/utils/visibility";
import { withAdmin } from "@/lib/server/viewer";
import { isUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ userId: string }> };

const MESSAGES = {
  same_player: ["Pick a different player.", 400],
  not_found: ["One of those players no longer exists. Reload the list.", 404],
  both_linked: ["Both players have signed up. Unlink one of them, then merge.", 409],
  changed: ["Something changed while this was open. Check the numbers again.", 409]
} as const;

function failure(error: unknown) {
  if (error instanceof MergeError) {
    const [message, status] = MESSAGES[error.code];
    return Response.json({ error: message, code: error.code }, { status });
  }
  console.error("Merging players failed:", error);
  return Response.json({ error: "Couldn't merge the players. Try again." }, { status: 500 });
}

const badIds = () => Response.json({ error: "Those aren't valid player ids.", code: "bad_ids" }, { status: 400 });

function isConfirm(value: unknown): value is MergeConfirm {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.accountMoves === "boolean" &&
    typeof v.picksMoved === "number" &&
    typeof v.picksDropped === "number" &&
    (v.email === null || typeof v.email === "string") &&
    Array.isArray(v.seasons) &&
    v.seasons.every((x) => typeof x === "object" && x !== null)
  );
}

// A hidden player looks like one that does not exist to an admin who may not see hidden players.
async function hiddenFromAdmin(ids: string[], canSeeHidden: boolean): Promise<boolean> {
  if (canSeeHidden) return false;
  return (await Promise.all(ids.map(isHiddenPlayer))).some(Boolean);
}

export const GET = withAdmin(async (request: Request, { params }: Context, admin) => {
  const { userId } = await params;
  const into = new URL(request.url).searchParams.get("into");
  if (!isUuid(userId) || into === null || !isUuid(into) || userId === into) return badIds();
  try {
    if (await hiddenFromAdmin([userId, into], admin.canSeeHidden === true)) throw new MergeError("not_found");
    return Response.json({ summary: await previewMerge(userId, into) });
  } catch (error) {
    return failure(error);
  }
});

export const POST = withAdmin(async (request: Request, { params }: Context, admin) => {
  const { userId } = await params;
  const body: unknown = await request.json().catch(() => null);
  const { into, confirm } = (body ?? {}) as { into?: unknown; confirm?: unknown };
  if (!isUuid(userId) || typeof into !== "string" || !isUuid(into) || userId === into || !isConfirm(confirm)) return badIds();
  try {
    if (await hiddenFromAdmin([userId, into], admin.canSeeHidden === true)) throw new MergeError("not_found");
    const summary = await mergePlayers(userId, into, confirm);
    for (const { season } of summary.seasons) revalidateTag(seasonTag(season), { expire: 0 });
    return Response.json({ summary });
  } catch (error) {
    return failure(error);
  }
});
