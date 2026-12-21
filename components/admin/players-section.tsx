"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Loader2, MoreVertical } from "lucide-react";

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
import { StatusIcon } from "@/components/admin/status-icon";
import { HiddenMark } from "@/components/hidden-mark";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exportLists } from "@/lib/admin-export";
import { type SortDir, type SortKey, sortPlayers } from "@/lib/admin-sort";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { ApiError } from "@/lib/api/client";
import { type AdminPlayer, useAdminSeason, useAdminUsers, useBackfillEmails, useEmailReceipt, useUnlinkPlayer } from "@/lib/api/hooks/use-admin-users";

const lastPlayed = (player: AdminPlayer) =>
  player.lastSeason === null ? "No picks yet" : `Last played ${player.lastSeason}`;

function SortHead({ label, sortKey, sort, onSort, className }: {
  label: string;
  sortKey: SortKey;
  sort: { key: SortKey; dir: SortDir };
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const active = sort.key === sortKey;
  const Arrow = sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(sortKey)} className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap font-semibold hover:underline">
        {label}
        {active && <Arrow className="h-4 w-4" aria-hidden />}
      </button>
    </TableHead>
  );
}

function copyNames(names: string[]) {
  if (names.length === 0) {
    toast({ title: "No names to copy", variant: "destructive" });
    return;
  }
  navigator.clipboard.writeText(names.join(", ")).then(
    () => toast({ title: `Copied ${names.length} ${names.length === 1 ? "name" : "names"}`, description: "Comma separated, ready to paste.", variant: "success" }),
    () => toast({ title: "Couldn't copy", description: "Your browser blocked the copy. Try again.", variant: "destructive" })
  );
}

export function PlayersSection({ readOnly = false }: { readOnly?: boolean }) {
  const season = useAdminSeason();
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "name", dir: "asc" });
  const sortBy = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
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
  const rows = useRef(new Map<string, HTMLTableRowElement>());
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
  const submittedCount = players?.filter((p) => p.linked && p.sheetStatus === "submitted").length ?? 0;
  const draftOnly = players?.filter((p) => p.linked && p.sheetStatus === "draft").length ?? 0;
  const missingEmail = players?.filter((p) => p.linked && !p.email).length ?? 0;
  const lists = players && season !== undefined ? exportLists(players, season) : null;

  return (
    <section aria-labelledby="players-heading" className="flex flex-col gap-2">
      <h2 id="players-heading" className="text-lg font-semibold">Players{readOnly && " (view only)"}</h2>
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
            {signedUp} signed up · {submittedCount} submitted · {draftOnly} draft only
            {" "}· {players.length - signedUp} not signed up (all years)
          </p>
          {lists && (
            <div className="flex flex-col gap-2 rounded-md border p-3" role="group" aria-label="Copy lists for email">
              <p className="text-sm font-medium">Copy a list of names</p>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button variant="outline" className="h-11 justify-start" onClick={() => copyNames(lists.submitted)}>
                  <Copy className="mr-2 h-4 w-4" aria-hidden /> Signed up and submitted ({lists.submitted.length})
                </Button>
                <Button variant="outline" className="h-11 justify-start" onClick={() => copyNames(lists.notSubmitted)}>
                  <Copy className="mr-2 h-4 w-4" aria-hidden /> Signed up, not submitted ({lists.notSubmitted.length})
                </Button>
                <Button variant="outline" className="h-11 justify-start" onClick={() => copyNames(lists.notSignedUp)}>
                  <Copy className="mr-2 h-4 w-4" aria-hidden /> Not signed up ({lists.notSignedUp.length})
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Copies names, comma separated. &quot;Not signed up&quot; covers players from the last 3 seasons.
              </p>
            </div>
          )}
          {!readOnly && missingEmail > 0 && (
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
          <p className="text-xs text-muted-foreground">Click Player, Signed up or Picks to sort. Click again to flip it. Signed up and Picks put the people who still need to act first.</p>
          <Table aria-label="Players">
            <TableHeader>
              <TableRow>
                <SortHead label="Player" sortKey="name" sort={sort} onSort={sortBy} className="min-w-44" />
                <SortHead label="Signed up" sortKey="signedUp" sort={sort} onSort={sortBy} className="w-32 text-center" />
                <SortHead label="Picks" sortKey="picks" sort={sort} onSort={sortBy} className="w-24 text-center" />
                {!readOnly && <TableHead className="w-14"><span className="sr-only">Actions</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortPlayers(players, sort.key, sort.dir).map((player) => (
                <TableRow
                  key={player.id}
                  ref={(el) => {
                    if (el) rows.current.set(player.id, el);
                    else rows.current.delete(player.id);
                  }}
                  tabIndex={-1}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <TableCell className="align-middle">
                    <p className="flex flex-wrap items-center gap-2 font-medium">{player.name.trim()}{player.isHidden && <HiddenMark />}</p>
                    <p className="text-sm text-muted-foreground">
                      <span className="break-all">
                        {player.linked ? (player.email ? `${player.email}${player.emailVerified ? "" : " (unverified)"}` : "No email on file") : "Hasn't signed up"}
                      </span>
                      <span className="block">{lastPlayed(player)}</span>
                    </p>
                  </TableCell>
                  <TableCell className="text-center align-middle">
                    <StatusIcon state={player.linked ? "yes" : "no"} label={player.linked ? "Signed up" : "Hasn't signed up"} />
                  </TableCell>
                  <TableCell className="text-center align-middle">
                    {player.sheetStatus === "submitted" ? (
                      <StatusIcon state="yes" label="Picks submitted" />
                    ) : player.sheetStatus === "draft" ? (
                      <StatusIcon state="partial" label="Draft picks saved, not submitted" />
                    ) : (
                      <StatusIcon state="no" label="No picks saved" />
                    )}
                  </TableCell>
                  {!readOnly && (
                    <TableCell className="text-right align-middle">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-11 w-11 shrink-0 p-0" aria-label={`Actions for ${player.name.trim()}`}>
                            <MoreVertical className="h-5 w-5" aria-hidden />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {player.sheetStatus === "submitted" && player.email && (
                            // One mutation serves every row: lock them all while a send is in flight, so none can double-send.
                            <DropdownMenuItem disabled={receipt.isPending} onSelect={() => sendReceipt(player)}>
                              Email a copy of their picks
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onSelect={() => {
                              opener.current = rows.current.get(player.id) ?? null;
                              returnTo.current = null;
                              setMergeFrom(player);
                            }}
                          >
                            Merge with another player…
                          </DropdownMenuItem>
                          {player.linked && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onSelect={() => {
                                  opener.current = rows.current.get(player.id) ?? null;
                                  returnTo.current = null;
                                  setTarget(player);
                                  setLastTarget(player);
                                }}
                              >
                                Remove their sign-up…
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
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
            <DialogTitle>Remove {shownTarget?.name.trim()}'s sign-up?</DialogTitle>
            <DialogDescription>
              {shownTarget?.email && <span className="mb-1 block break-all font-medium">{shownTarget.email}</span>}
              Their picks stay. They&apos;ll choose their player again the next time they open the pool.
            </DialogDescription>
          </DialogHeader>
          {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
          <DialogFooter>
            <Button variant="outline" className="h-11" onClick={close} disabled={unlink.isPending}>Cancel</Button>
            <Button variant="destructive" className="h-11" onClick={confirm} disabled={unlink.isPending} aria-busy={unlink.isPending}>
              {unlink.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {unlink.isPending ? "Removing" : "Remove sign-up"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
