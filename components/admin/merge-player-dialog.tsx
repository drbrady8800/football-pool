"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { ApiError } from "@/lib/api/client";
import type { AdminPlayer } from "@/lib/api/hooks/use-admin-users";
import { type MergeSummary, useMergePlayers, useMergePreview } from "@/lib/api/hooks/use-merge-players";

const red = "text-miss";
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function mergeSentences(summary: MergeSummary, fromName: string, intoName: string): string[] {
  const lines: string[] = [];
  for (const s of summary.seasons) {
    if (s.moved > 0 || s.score === "moved") {
      const what = [s.moved > 0 ? plural(s.moved, "pick", "picks") : null, s.score === "moved" ? "the championship score" : null]
        .filter(Boolean)
        .join(" and ");
      const verb = s.moved === 1 && s.score !== "moved" ? "moves" : s.moved === 0 ? "moves" : "move";
      lines.push(`${s.season}: ${what} ${verb} to ${intoName}.`);
    }
    if (s.dropped > 0) {
      lines.push(
        s.submission !== null
          ? `${s.season}: ${plural(s.dropped, "pick is", "picks are")} dropped. One player's whole sheet is kept for each season, and the submitted one wins.`
          : `${s.season}: ${plural(s.dropped, "pick is", "picks are")} not used, because ${intoName} already has picks on those games.`
      );
    }
    if (s.submission === "moved") lines.push(`${s.season}: ${fromName}'s submitted sheet moves to ${intoName}.`);
    if (s.submission === "dropped") lines.push(`${s.season}: ${fromName}'s sheet is dropped; ${intoName}'s sheet stays.`);
    if (s.score === "dropped") {
      lines.push(`${s.season}: ${fromName}'s championship score is not used; ${intoName} already has one.`);
    }
  }
  if (summary.accountMoves) {
    lines.push(summary.email ? `The sign-in for ${summary.email} moves to ${intoName}.` : `The sign-in moves to ${intoName}.`);
  }
  if (summary.picksMoved === 0 && !summary.seasons.some((s) => s.score === "moved")) lines.push("No picks to move.");
  return lines;
}

type Props = {
  from: AdminPlayer | null;
  players: AdminPlayer[];
  onClose: () => void;
  onMerged: (intoId: string) => void;
  // Where focus goes once the dialog has closed.
  returnFocus: () => void;
};

export function MergePlayerDialog({ from, players, onClose, onMerged, returnFocus }: Props) {
  const ids = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const filterInput = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState("");
  const [intoId, setIntoId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [changed, setChanged] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Kept so the text does not blank while the dialog closes.
  const [fromName, setFromName] = useState("");
  const [intoName, setIntoName] = useState("");

  const merge = useMergePlayers();
  const preview = useMergePreview(from?.id ?? null, intoId, attempt, !merge.isPending && !merge.isSuccess);

  useEffect(() => {
    if (from) {
      setFromName(from.name.trim());
      setFilter("");
      setIntoId(null);
      setChanged(false);
      setFailure(null);
      merge.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from?.id]);

  const previewError = preview.error instanceof ApiError ? preview.error : null;
  const bothLinked = previewError?.code === "both_linked";
  const summary = preview.data;
  const ready = summary !== undefined && !preview.isFetching;

  // The summary is on screen: move focus to Cancel.
  useEffect(() => {
    if (ready) cancel.current?.focus();
  }, [ready]);
  // A refused merge disabled the focused button: put focus back on Cancel.
  useEffect(() => {
    if (failure) cancel.current?.focus();
  }, [failure]);
  useEffect(() => {
    if (bothLinked) cancel.current?.focus();
  }, [bothLinked]);

  const query = filter.trim().toLowerCase();
  const others = players.filter((p) => p.id !== from?.id);
  const shown = query ? others.filter((p) => p.name.toLowerCase().includes(query)) : others;

  const choose = (player: AdminPlayer) => {
    setIntoName(player.name.trim());
    setIntoId(player.id);
    setChanged(false);
    setFailure(null);
  };
  const chooseAgain = () => {
    setIntoId(null);
    setChanged(false);
    setFailure(null);
    setTimeout(() => filterInput.current?.focus(), 0);
  };

  const confirm = () => {
    if (!from || !intoId || !summary) return;
    setFailure(null);
    const { from: _f, into: _i, ...shownSummary } = summary;
    merge.mutate(
      { fromId: from.id, intoId, confirm: shownSummary },
      {
        onSuccess: (done) => {
          toast({
            title: `${fromName} merged into ${intoName}`,
            description: done.picksDropped > 0 ? `${plural(done.picksDropped, "pick was", "picks were")} not used.` : undefined,
            variant: "success"
          });
          onMerged(intoId);
        },
        onError: (e) => {
          if (e instanceof ApiError && e.code === "changed") {
            setChanged(true);
            setAttempt((a) => a + 1);
          } else {
            setFailure(e.message);
          }
        }
      }
    );
  };

  const close = () => {
    if (!merge.isPending) onClose();
  };

  const rowClass =
    "flex min-h-11 cursor-pointer items-center gap-4 rounded-control px-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring";

  return (
    <Dialog open={from !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto text-left"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          returnFocus();
        }}
      >
        <DialogHeader className="text-left">
          <DialogTitle>Merge {fromName} into…</DialogTitle>
          <DialogDescription>Pick the player to keep.</DialogDescription>
        </DialogHeader>

        {intoId === null ? (
          <div>
            <label htmlFor={`${ids}-filter`} className="sr-only">Find a player</label>
            <input
              ref={filterInput}
              id={`${ids}-filter`}
              type="search"
              autoComplete="off"
              placeholder="Find a player"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-11 w-full rounded-control border border-input bg-background px-3 text-base placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            <div role="group" aria-label="Players" className="mt-3">
              <div className="divide-y">
                {shown.map((player) => (
                  <button key={player.id} type="button" className={`${rowClass} w-full text-left`} onClick={() => choose(player)}>
                    <span className="flex-1">{player.name.trim()}</span>
                    {player.lastSeason !== null && (
                      <span className="text-sm text-muted-foreground">Last played {player.lastSeason}</span>
                    )}
                  </button>
                ))}
                {shown.length === 0 && (
                  <p className="flex min-h-11 items-center px-3 text-sm text-muted-foreground">
                    No player matches &ldquo;{filter.trim()}&rdquo;.
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 text-sm">
            {changed && (
              <p role="alert" className={`font-medium ${red}`}>
                Something changed while this was open. Check the numbers again.
              </p>
            )}
            {preview.isPending || preview.isFetching ? (
              <p role="status" className="flex min-h-11 items-center text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                Checking
              </p>
            ) : bothLinked ? (
              <p role="alert" className={`font-medium ${red}`}>
                {fromName} and {intoName} have both signed up, with different accounts. Unlink one of them, then merge.
              </p>
            ) : previewError || preview.isError ? (
              <p role="alert" className={`font-medium ${red}`}>{preview.error?.message}</p>
            ) : summary ? (
              <>
                {mergeSentences(summary, fromName, intoName).map((line) => <p key={line}>{line}</p>)}
                <p className="font-semibold">{fromName} is removed from the pool. You can&apos;t undo this here.</p>
              </>
            ) : null}
            <Button variant="link" className="h-11 self-start px-0" onClick={chooseAgain} disabled={merge.isPending}>
              Choose someone else
            </Button>
          </div>
        )}

        {failure && <p role="alert" className={`text-sm font-medium ${red}`}>{failure}</p>}
        <DialogFooter>
          <Button ref={cancel} variant="outline" className="h-11" onClick={close} disabled={merge.isPending}>Cancel</Button>
          {intoId !== null && !bothLinked && (
            <Button
              variant="destructive"
              className="h-11"
              onClick={confirm}
              disabled={!ready || merge.isPending}
              aria-busy={merge.isPending}
            >
              {merge.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {merge.isPending ? "Merging" : `Merge into ${intoName}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
