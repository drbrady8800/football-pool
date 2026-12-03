import { setEasyMode } from "@/db/utils/pool-users";
import { parseEasyModeBody } from "@/lib/easy-mode";
import { withUser } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export const PUT = withUser(async (request, _context, user) => {
  const on = parseEasyModeBody(await request.json().catch(() => null));
  if (on === null) return Response.json({ error: "Send on: true or false.", code: "bad_request" }, { status: 400 });
  try {
    await setEasyMode(user.id, on);
    return Response.json({ on });
  } catch (error) {
    console.error("Saving easy mode failed:", error);
    return Response.json({ error: "Couldn't save your text size. Try again.", code: "server_error" }, { status: 500 });
  }
});
