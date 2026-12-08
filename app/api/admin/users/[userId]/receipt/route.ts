import { sendPickReceipt } from "@/db/utils/pick-receipt";
import { currentSeason } from "@/lib/server/current-season";
import { withAdmin } from "@/lib/server/viewer";
import { isUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

// Sends the player's receipt for the current season again, including for CSV sheets and ones already sent.
export const POST = withAdmin(async (
  _request: Request,
  { params }: { params: Promise<{ userId: string }> }
) => {
  const { userId } = await params;
  if (!isUuid(userId)) {
    return Response.json({ error: "That isn't a valid player id." }, { status: 400 });
  }
  const outcome = await sendPickReceipt(userId, currentSeason(), { force: true });
  switch (outcome) {
    case "sent":
    case "logged":
    case "already_sent":
      return Response.json({ outcome });
    case "not_submitted":
      return Response.json({ error: "That player hasn't submitted picks this season." }, { status: 404 });
    case "no_email":
      return Response.json({ error: "That player has no email address on file." }, { status: 422 });
    case "failed":
      return Response.json({ error: "Couldn't send the email. Try again." }, { status: 502 });
  }
});
