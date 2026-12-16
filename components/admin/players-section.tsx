"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { MergePlayerDialog } from "@/components/admin/merge-player-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { ApiError } from "@/lib/api/client";
import { type AdminPlayer, useAdminUsers, useBackfillEmails, useEmailReceipt, useUnlinkPlayer } from "@/lib/api/hooks/use-admin-users";

const SHEET: Record<AdminPlayer["sheetStatus"], string> = {
  submitted: "Picks submitted",
  draft: "Draft only, not entered",
  none: "No picks saved"
};
const lastPlayed = (player: AdminPlayer) =>
  player.lastSeason === null ? "No picks yet" : `Last played ${player.lastSeason}`;

export function PlayersSection() {
  const { data: players, isPending, isError, error, refetch } = useAdminUsers();
  const unlink = useUnlinkPlayer();
  const receipt = useEmailReceipt();
  const backfill = useBackfillEmails();
  const runBackfill = () =>
    backfill.mutate(undefined, {
      onSuccess: (r) => {
        const parts = [
          `${r.updated} of ${r.checked} emails filled in${r.unverified > 0 ? ` (${r.unverified} unverified)` : ""}`,
          r.receiptsSent > 0 ? `${r.receiptsSent} receipts emailed` : null,
          r.receiptsFailed > 0 ? `${r.receiptsFailed} receipts failed` : null,
          r.noEmail > 0 ? `${r.noEmail} accounts have no email` : null,
          r.emailTaken > 0 ? `${r.emailTaken} already used by another player` : null,
          r.failed > 0 ? `${r.failed} failed` : null
        ].filter(Boolean);
        toast({ title: "Email backfill done", description: parts.join(". ") + ".", variant: r.failed > 0 || r.receiptsFailed > 0 ? "destructive" : "success" });
      },
      onError: (e) => toast({ title: "Backfill failed", description: e.message, variant: "destructive" })
    });
  const sendReceipt = (player: AdminPlayer) =>
    receipt.mutate(player.id, {
      onSuccess: (outcome) =>
        outcome === "logged"
          ? toast({ title: "Receipt not sent", description: "Email is in log mode on this site: the receipt was written to the server log only.", variant: "destructive" })
          : toast({ title: "Receipt sent", description: `Emailed ${player.name.trim()} a copy of their picks.`, variant: "success" }),
      onError: (e) => toast({ title: "Receipt not sent", description: e.message, variant: "destructive" })
    });
  const router = useRouter();
  const [target, setTarget] = useState<AdminPlayer | null>(null);
  // Kept after closing so the title does not go blank during the closing animation.
  const [lastTarget, setLastTarget] = useState<AdminPlayer | null>(null);
  const [mergeFrom, setMergeFrom] = useState<AdminPlayer | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const opener = useRef<HTMLElement | null>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  // The admin unlinked their own row: the API now refuses them, so reload the
  // page and let the server show the screen that fits (banner or admin-only).
  const lostAccess = isError && error instanceof ApiError && (error.status === 401 || error.status === 403);
  useEffect(() => {
    if (lostAccess) router.refresh();
  }, [lostAccess, router]);

  const close = () => {
    if (unlink.isPending) return;
    setTarget(null);
    setFailure(null);
  };

  const confirm = () => {
    if (!target) return;
    const { id, name } = target;
    setFailure(null);
    unlink.mutate(id, {
      onSuccess: (message) => {
        toast({ title: message, description: `${name.trim()} can choose their player again.`, variant: "success" });
        setTarget(null);
        router.refresh();
        // The Unlink button is gone now: focus goes to the row instead.
        returnTo.current = rows.current.get(id) ?? null;
      },
      onError: (e) => setFailure(e.message)
    });
  };

  // The row as it is now, so the dialog names the email the admin is about to unlink.
  const shownTarget = (players?.find((p) => p.id === (target ?? lastTarget)?.id) ?? target ?? lastTarget);

  const signedUp = players?.filter((p) => p.linked).length ?? 0;
  const missingEmail = players?.filter((p) => p.linked && !p.email).length ?? 0;

  return (
    <section aria-labelledby="players-heading" className="flex flex-col gap-2">
      <h2 id="players-heading" className="text-lg font-semibold">Players</h2>
      {isPending && (
        <div className="flex flex-col gap-3" role="status" aria-label="Loading players">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11 w-full" />)}
        </div>
      )}
      {lostAccess && <p role="status" className="text-sm text-muted-foreground">Your access changed. Reloading.</p>}
      {isError && !lostAccess && (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm">
          <p className="text-destructive">{error.message}</p>
          <Button variant="outline" className="h-11" onClick={() => refetch()}>Try again</Button>
        </div>
      )}
      {players && (
        <>
          <p className="text-sm text-muted-foreground">
            {signedUp} of {players.length} players have signed up
          </p>
          {missingEmail > 0 && (
            <div className="flex flex-col items-start gap-1">
              <p className="text-sm text-muted-foreground">
                {missingEmail} signed-up {missingEmail === 1 ? "player has" : "players have"} no email on file. This looks the addresses up and emails each one their picks receipt.
              </p>
              <Button variant="outline" className="h-11" onClick={runBackfill} disabled={backfill.isPending} aria-busy={backfill.isPending}>
                {backfill.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                {backfill.isPending ? "Backfilling" : "Backfill emails and send receipts"}
              </Button>
            </div>
          )}
          <ul className="divide-y">
            {players.map((player) => (
              <li
                key={player.id}
                ref={(el) => {
                  if (el) rows.current.set(player.id, el);
                  else rows.current.delete(player.id);
                }}
                tabIndex={-1}
                className="flex flex-col gap-1 py-2 outline-none sm:flex-row sm:items-center sm:justify-between sm:gap-3 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{player.name.trim()}</p>
                  <p className="text-sm text-muted-foreground">
                    {player.linked ? (
                      <span className="break-all">{player.email ? `${player.email}${player.emailVerified ? "" : " (unverified)"}` : "No email on file"}</span>
                    ) : (
                      "Not signed up"
                    )}
                    <span className="block">{lastPlayed(player)}</span>
                    <span className="block">{SHEET[player.sheetStatus]} this season</span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-1">
                  {player.sheetStatus === "submitted" && player.email && (
                    <Button
                      variant="ghost"
                      className="h-11 shrink-0"
                      onClick={() => sendReceipt(player)}
                      // One mutation serves every row: lock them all while a send is in flight, so none can double-send.
                      disabled={receipt.isPending}
                      aria-busy={receipt.isPending && receipt.variables === player.id}
                      aria-label={`Email ${player.name.trim()} a receipt of their picks`}
                    >
                      {receipt.isPending && receipt.variables === player.id && <Loader2 className="animate-spin" aria-hidden />}
                      Email receipt
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    className="h-11 shrink-0"
                    onClick={(e) => {
                      opener.current = e.currentTarget;
                      returnTo.current = null;
                      setMergeFrom(player);
                    }}
                    aria-label={`Merge ${player.name.trim()} into another player`}
                  >
                    Merge into…
                  </Button>
                  {player.linked && (
                    <Button
                      variant="ghost"
                      className="h-11 shrink-0"
                      onClick={(e) => {
                        opener.current = e.currentTarget;
                        returnTo.current = null;
                        setTarget(player);
                        setLastTarget(player);
                      }}
                      aria-label={`Unlink ${player.name.trim()}`}
                    >
                      Unlink
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <MergePlayerDialog
        from={mergeFrom}
        players={players ?? []}
        onClose={() => setMergeFrom(null)}
        returnFocus={() => (returnTo.current ?? opener.current)?.focus()}
        onMerged={(intoId) => {
          // The merged-away row is gone: focus goes to the row that was kept.
          returnTo.current = rows.current.get(intoId) ?? null;
          setMergeFrom(null);
          router.refresh();
        }}
      />

      <Dialog open={target !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            (returnTo.current ?? opener.current)?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Unlink {shownTarget?.name.trim()}?</DialogTitle>
            <DialogDescription>
              {shownTarget?.email && <span className="mb-1 block break-all font-medium">{shownTarget.email}</span>}
              They&apos;ll choose their player again the next time they open the pool.
            </DialogDescription>
          </DialogHeader>
          {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
          <DialogFooter>
            <Button variant="outline" className="h-11" onClick={close} disabled={unlink.isPending}>Cancel</Button>
            <Button variant="destructive" className="h-11" onClick={confirm} disabled={unlink.isPending} aria-busy={unlink.isPending}>
              {unlink.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {unlink.isPending ? "Unlinking" : "Unlink"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
