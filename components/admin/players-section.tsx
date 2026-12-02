"use client";

import { useRef, useState } from "react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { type AdminPlayer, useAdminUsers, useUnlinkPlayer } from "@/lib/api/hooks/use-admin-users";

const lastPlayed = (player: AdminPlayer) =>
  player.lastSeason === null ? "No picks yet" : `Last played ${player.lastSeason}`;

export function PlayersSection() {
  const { data: players, isPending, isError, error, refetch } = useAdminUsers();
  const unlink = useUnlinkPlayer();
  const [target, setTarget] = useState<AdminPlayer | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const opener = useRef<HTMLElement | null>(null);
  const returnTo = useRef<HTMLElement | null>(null);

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
        // The Unlink button is gone now: focus goes to the row instead.
        returnTo.current = rows.current.get(id) ?? null;
      },
      onError: (e) => setFailure(e.message)
    });
  };

  const signedUp = players?.filter((p) => p.linked).length ?? 0;

  return (
    <section aria-labelledby="players-heading" className="flex flex-col gap-2">
      <h2 id="players-heading" className="text-lg font-semibold">Players</h2>
      {isPending && (
        <div className="flex flex-col gap-3" role="status" aria-label="Loading players">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11 w-full" />)}
        </div>
      )}
      {isError && (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm">
          <p className="text-destructive">{error.message}</p>
          <Button variant="outline" onClick={() => refetch()}>Try again</Button>
        </div>
      )}
      {players && (
        <>
          <p className="text-sm text-muted-foreground">
            {signedUp} of {players.length} players have signed up
          </p>
          <ul className="divide-y">
            {players.map((player) => (
              <li
                key={player.id}
                ref={(el) => {
                  if (el) rows.current.set(player.id, el);
                  else rows.current.delete(player.id);
                }}
                tabIndex={-1}
                className="flex items-center justify-between gap-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{player.name.trim()}</p>
                  <p className="text-sm text-muted-foreground">
                    {player.linked ? (
                      <span className="break-all">{player.email ?? "No email on file"}</span>
                    ) : (
                      "Not signed up"
                    )}
                    <span className="block">{lastPlayed(player)}</span>
                  </p>
                </div>
                {player.linked && (
                  <Button
                    variant="ghost"
                    className="h-11 shrink-0"
                    onClick={(e) => {
                      opener.current = e.currentTarget;
                      returnTo.current = null;
                      setTarget(player);
                    }}
                    aria-label={`Unlink ${player.name.trim()}`}
                  >
                    Unlink
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog open={target !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            (returnTo.current ?? opener.current)?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Unlink {target?.name.trim()}?</DialogTitle>
            <DialogDescription>
              They&apos;ll choose their player again the next time they open the pool.
            </DialogDescription>
          </DialogHeader>
          {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={unlink.isPending}>Cancel</Button>
            <Button variant="destructive" onClick={confirm} disabled={unlink.isPending}>
              {unlink.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Unlink
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
