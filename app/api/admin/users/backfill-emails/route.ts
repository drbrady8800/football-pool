import { clerkClient } from "@clerk/nextjs/server";

import { sendPickReceipt } from "@/db/utils/pick-receipt";
import { backfillPlayerEmail, listLinkedPlayersMissingEmail } from "@/db/utils/pool-users";
import { primaryEmail } from "@/lib/access";
import { currentSeason } from "@/lib/server/current-season";
import { withAdmin } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

const SEND_GAP_MS = 600;

type BackfillSummary = {
  checked: number; // signed-up players with no email on file
  updated: number; // emails filled in from Clerk
  unverified: number; // of those, addresses Clerk had not verified
  noEmail: number; // Clerk has no primary email for the account
  emailTaken: number; // another player already has that address
  failed: number; // Clerk lookup or save failed
  receiptsSent: number; // picks receipts emailed to the players just filled in
  receiptsFailed: number;
};

// Fills in missing emails from Clerk, verified or not, and emails each filled-in player their
// receipt if they submitted this season. Safe to run again: it only touches players with no email,
// and a receipt that was already sent (or a CSV sheet) is skipped like any automatic send.
export const POST = withAdmin(async () => {
  const season = currentSeason();
  const summary: BackfillSummary = { checked: 0, updated: 0, unverified: 0, noEmail: 0, emailTaken: 0, failed: 0, receiptsSent: 0, receiptsFailed: 0 };
  try {
    const missing = await listLinkedPlayersMissingEmail();
    summary.checked = missing.length;
    const clerk = await clerkClient();
    for (const player of missing) {
      try {
        const account = await clerk.users.getUser(player.clerkUserId);
        const email = primaryEmail({
          primaryId: account.primaryEmailAddressId,
          emails: account.emailAddresses.map((e) => ({ id: e.id, address: e.emailAddress, verified: e.verification?.status === "verified" }))
        });
        if (!email) {
          summary.noEmail++;
          continue;
        }
        const saved = await backfillPlayerEmail(player.id, email.address, email.verified);
        if (saved === "email_taken") summary.emailTaken++;
        if (saved !== "ok") continue;
        summary.updated++;
        if (!email.verified) summary.unverified++;
        const receipt = await sendPickReceipt(player.id, season);
        await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS)); // stay under Resend's 2 requests a second
        if (receipt === "sent" || receipt === "logged") summary.receiptsSent++;
        if (receipt === "failed") summary.receiptsFailed++;
      } catch (error) {
        console.error(`Email backfill failed for player ${player.id}:`, error);
        summary.failed++;
      }
    }
    return Response.json(summary);
  } catch (error) {
    console.error("Email backfill failed:", error);
    return Response.json({ error: "Couldn't backfill the emails. Try again." }, { status: 500 });
  }
});
