"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";

import { EasyModeOffer } from "@/components/easy-mode/easy-mode-offer";
import { PenCircle } from "@/components/auth/pen-circle";
import { Button } from "@/components/ui/button";
import { apiFetch, ApiError } from "@/lib/api/client";
import type { ClaimablePlayer, ClaimRequest } from "@/lib/access";
import { cn } from "@/lib/utils";
import { useYearHref } from "@/lib/contexts/year-context";

const NEW = "new";
const ENTER_NAME = "Enter your name";

// Design table; `taken` names the player the person tried to claim.
function messageFor(error: unknown, name: string): string {
  if (!(error instanceof ApiError)) return "Couldn't save your choice. Try again.";
  switch (error.code) {
    case "taken":
      return `Someone else just claimed ${name}. The list is up to date now; pick again.`;
    case "unknown_player":
      return "That player is no longer on the list. Pick again.";
    case "name_empty":
      return ENTER_NAME;
    case "name_taken":
      return "That name is already taken. If it's you, choose it from the list.";
    case "email_taken":
      return "Your email address already belongs to another player. Ask the pool admin to unlink it.";
    default:
      return error.message;
  }
}

const field =
  "h-11 w-full rounded-control border border-input bg-background px-3 text-base placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pen";

type ChoosePlayerProps = {
  players: ClaimablePlayer[];
  // A same-site path (already checked by safeReturnPath) to open once claimed.
  returnTo?: string;
  // The text-size setting the visitor already has (their cookie); copied to the account at claim.
  easyOn?: boolean;
};

export function ChoosePlayer({ players, returnTo = "/", easyOn = false }: ChoosePlayerProps) {
  const router = useRouter();
  const yearHref = useYearHref();
  const ids = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const hasList = players.length > 0;

  const [filter, setFilter] = useState("");
  const [choice, setChoice] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [claimed, setClaimed] = useState(false);

  const chosen = choice === NEW ? null : players.find((p) => p.id === choice) ?? null;
  const typedName = newName.trim();
  // With no one left to claim (also after a refresh empties the list), only the name field is offered.
  const isNew = !hasList || choice === NEW;
  const query = filter.trim().toLowerCase();
  const shown = query ? players.filter((p) => p.name.toLowerCase().includes(query)) : players;

  const claim = useMutation({
    mutationFn: (request: ClaimRequest) =>
      apiFetch<{ ok: true }>("/onboarding", {
        method: "POST",
        json: request,
        errorMessage: "Couldn't save your choice. Try again."
      }),
    onSuccess: () => {
      // The one-time size offer comes before leaving; it ends with a full load (header, banner and
      // every cached query start over as a player). The page is not refreshed, so it stays here.
      setClaimed(true);
    },
    onError: (error, request) => {
      const name = "playerId" in request ? players.find((p) => p.id === request.playerId)?.name ?? "that player" : "";
      setMessage(messageFor(error, name));
      if (error instanceof ApiError && (error.code === "taken" || error.code === "unknown_player")) {
        setChoice(null);
        router.refresh();
      }
      if (error instanceof ApiError && (error.code === "name_empty" || error.code === "name_taken")) {
        nameInput.current?.focus();
      }
    }
  });

  function choose(value: string) {
    setChoice(value);
    setMessage(null);
    if (value === NEW && !newName && filter.trim()) setNewName(filter.trim());
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (claim.isPending) return;
    if (isNew) {
      if (!typedName) {
        setMessage(ENTER_NAME);
        nameInput.current?.focus();
        return;
      }
      claim.mutate({ name: typedName });
    } else if (chosen) {
      claim.mutate({ playerId: chosen.id });
    }
  }

  const label = chosen ? `Play as ${chosen.name}` : isNew ? (typedName ? `Play as ${typedName}` : "Join the pool") : "Pick your name";
  const rowClass =
    "flex min-h-11 cursor-pointer items-center gap-4 rounded-control px-3 hover:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-pen";
  const radioClass = "h-4 w-4 shrink-0 accent-pen focus-visible:outline-none";

  if (claimed) return <EasyModeOffer current={easyOn} next={`/continue?to=${encodeURIComponent(yearHref(returnTo))}`} />;

  return (
    <form onSubmit={submit} className="pb-36 lg:pb-0" noValidate>
      <h1 className="text-2xl font-semibold">Which player are you?</h1>
      <p className="mt-2 text-muted-foreground">
        {hasList ? "Pick your name to keep your past picks." : "Enter your name to join the pool."}
      </p>

      {hasList && (
        <>
          <label htmlFor={`${ids}-filter`} className="sr-only">Find your name</label>
          <input
            id={`${ids}-filter`}
            type="search"
            autoComplete="off"
            placeholder="Find your name"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className={cn(field, "mt-6")}
          />

          <fieldset className="mt-3">
            <legend className="sr-only">Players</legend>
            <div className="divide-y divide-border">
              {shown.map((player) => (
                <label key={player.id} className={rowClass}>
                  <input
                    type="radio"
                    name="player"
                    value={player.id}
                    checked={choice === player.id}
                    onChange={() => choose(player.id)}
                    className={radioClass}
                  />
                  <span className="flex-1">
                    {choice === player.id ? <PenCircle>{player.name}</PenCircle> : player.name}
                  </span>
                  {player.lastSeason !== null && (
                    <span className="text-sm text-muted-foreground">Last played {player.lastSeason}</span>
                  )}
                </label>
              ))}
              {shown.length === 0 && (
                <p className="flex min-h-11 items-center px-3 text-sm text-muted-foreground">
                  No player matches &ldquo;{filter.trim()}&rdquo;.
                </p>
              )}
              <label className={rowClass}>
                <input
                  type="radio"
                  name="player"
                  value={NEW}
                  checked={isNew}
                  onChange={() => choose(NEW)}
                  className={radioClass}
                />
                <span className="flex-1">
                  {isNew ? <PenCircle>I&apos;m new</PenCircle> : "I'm new"}
                </span>
              </label>
            </div>
          </fieldset>
        </>
      )}

      {isNew && (
        <div className={hasList ? "mt-4 pl-10" : "mt-6"}>
          <label htmlFor={`${ids}-name`} className="text-sm font-medium">Your name</label>
          <input
            ref={nameInput}
            id={`${ids}-name`}
            autoComplete="name"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (message === ENTER_NAME) setMessage(null);
            }}
            aria-describedby={`${ids}-hint`}
            aria-invalid={message === ENTER_NAME || undefined}
            className={cn(field, "mt-1.5")}
          />
          <p id={`${ids}-hint`} className="mt-1.5 text-sm text-muted-foreground">As it should appear on the leaderboard</p>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background p-4 lg:static lg:mt-8 lg:border-0 lg:p-0">
        {message && (
          <p role="alert" className="mb-3 text-sm text-miss">{message}</p>
        )}
        <Button
          type="submit"
          disabled={(!isNew && !chosen) || claim.isPending}
          className="h-11 w-full bg-pen text-base text-primary-foreground hover:bg-pen/90 focus-visible:ring-pen lg:w-auto lg:px-6"
        >
          {claim.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {label}
        </Button>
      </div>
    </form>
  );
}
