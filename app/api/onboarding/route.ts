import { claimPlayer, createPlayer, listPlayerRows, type ClaimResult } from "@/db/utils/pool-users";
import { EASY_COOKIE, parseEasyCookie } from "@/lib/easy-mode";
import { decideClaim, parseClaimRequest } from "@/lib/access";
import { getAccountEmail, withSession } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

type FailureCode = Exclude<ClaimResult, "ok" | "already_linked"> | "unknown_player" | "name_empty" | "bad_request";

// The Design table's text; the client puts the player's name back into `taken`.
const failures: Record<FailureCode, { status: number; error: string }> = {
  bad_request: { status: 400, error: "Choose a player or enter your name." },
  name_empty: { status: 400, error: "Enter your name" },
  unknown_player: { status: 404, error: "That player is no longer on the list. Pick again." },
  taken: { status: 409, error: "Someone else just claimed that player. The list is up to date now; pick again." },
  name_taken: { status: 409, error: "That name is already taken. If it's you, choose it from the list." },
  email_taken: {
    status: 409,
    error: "Your email address already belongs to another player. Ask the pool admin to unlink it."
  }
};

const fail = (code: FailureCode) =>
  Response.json({ error: failures[code].error, code }, { status: failures[code].status });

const answer = (result: ClaimResult) =>
  result === "ok" || result === "already_linked" ? Response.json({ ok: true }) : fail(result);

export const POST = withSession(async (request, _context, { clerkUserId }) => {
  const claim = parseClaimRequest(await request.json().catch(() => null));
  if (!claim) return fail("bad_request");

  try {
    const easyMode = parseEasyCookie(request.cookies.get(EASY_COOKIE)?.value);
    const [players, email] = await Promise.all([listPlayerRows(), getAccountEmail()]);
    const decision = decideClaim({
      clerkUserId,
      request: claim,
      players,
      email,
      adminEmails: process.env.ADMIN_EMAILS
    });
    switch (decision.kind) {
      case "already_linked":
        return answer("already_linked");
      case "reject":
        return fail(decision.code);
      case "claim":
        return answer(await claimPlayer(decision.playerId, { clerkUserId, email: decision.email, emailVerified: decision.emailVerified, isAdmin: decision.isAdmin, easyMode }));
      case "create":
        return answer(await createPlayer(decision.name, { clerkUserId, email: decision.email, emailVerified: decision.emailVerified, isAdmin: decision.isAdmin, easyMode }));
    }
  } catch (error) {
    console.error("Choosing a player failed:", error);
    return Response.json({ error: "Couldn't save your choice. Try again.", code: "server_error" }, { status: 500 });
  }
});
