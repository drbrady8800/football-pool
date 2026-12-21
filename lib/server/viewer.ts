import "server-only";

import { auth, currentUser } from "@clerk/nextjs/server";
import { cache } from "react";

import { findPoolUserByClerkId, promoteToAdmin } from "@/db/utils/pool-users";
import { canSeeHiddenPlayers, isVerifiedAdmin, isVerifiedHiddenPlayerViewer, isVerifiedViewer, primaryEmail, type AccountEmail, type Viewer } from "@/lib/access";
import { createGuards } from "@/lib/server/guards";

export { AccessError, type Handler } from "@/lib/server/guards";

// Who is asking: one Clerk session read and one DB read, no Clerk API call.
// A player whose stored email (verified when it was written) is listed in
// ADMIN_EMAILS is promoted here; removing an address does not demote.
export const getViewer = cache(async (): Promise<Viewer> => {
  const { userId } = await auth();
  if (!userId) return { state: "signed_out" };
  const user = await findPoolUserByClerkId(userId);
  if (!user) return { state: "unlinked", clerkUserId: userId };
  // Seeing hidden players follows HIDDEN_PLAYER_VIEWERS on every request and is never stored. Admin grants nothing here.
  const canSeeHidden = isVerifiedHiddenPlayerViewer(user, process.env.HIDDEN_PLAYER_VIEWERS);
  if (!user.isAdmin && isVerifiedAdmin(user, process.env.ADMIN_EMAILS)) {
    await promoteToAdmin(user);
    return { state: "player", user: { ...user, isAdmin: true, canSeeHidden } };
  }
  // Read-only access follows VIEWER_EMAILS on every request and is never stored.
  return { state: "player", user: { ...user, isViewer: isVerifiedViewer(user, process.env.VIEWER_EMAILS), canSeeHidden } };
});

// Whether this request may see hidden players: the one answer every route and server component
// passes down to its queries (db/utils/visibility.ts). Fails closed: if the viewer can't be read,
// hidden players stay hidden and the page still loads.
export async function canViewHiddenPlayers(): Promise<boolean> {
  if (!process.env.HIDDEN_PLAYER_VIEWERS?.trim()) return false;
  try {
    return canSeeHiddenPlayers(await getViewer());
  } catch (error) {
    console.error("Hidden-player check failed; treating the viewer as not allowed:", error);
    return false;
  }
}

export const { requireUser, requireAdmin, requireAdminView, withPublic, withSession, withUser, withAdmin, withAdminView } = createGuards(getViewer);

// The signed-in account's primary email with its verified flag; unverified ones are kept for receipts.
export async function getAccountEmail(): Promise<AccountEmail | null> {
  const user = await currentUser();
  if (!user) return null;
  return primaryEmail({
    primaryId: user.primaryEmailAddressId,
    emails: user.emailAddresses.map((e) => ({
      id: e.id,
      address: e.emailAddress,
      verified: e.verification?.status === "verified"
    }))
  });
}
