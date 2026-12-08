"use client";

import { useMutation } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState } from "react";

import { ErrorState } from "@/components/states/error-state";
import { saveEasyMode } from "@/lib/api/easy-mode";
import { easyCookie } from "@/lib/easy-mode";
import { cn } from "@/lib/utils";

// Each choice is drawn at the size it stands for (inline px so easy mode's root scaling
// does not change the "This size" preview), so the choice explains itself.
const choices = [
  { easy: false, title: "This size", text: "16px", button: "44px" },
  { easy: true, title: "Bigger text and buttons", text: "20px", button: "56px" }
] as const;

export function EasyModeOffer({ current, next }: { current: boolean; next: string }) {
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async (on: boolean) => {
      if (on !== current) {
        // The account is a player now, so it is saved there; the cookie keeps signed-out visits the same.
        await saveEasyMode(on);
        document.cookie = easyCookie(on);
      }
    },
    onSuccess: () => window.location.replace(next),
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save your text size. Check your connection and try again.")
  });

  return (
    <section aria-labelledby="easy-offer-title">
      <h1 id="easy-offer-title" className="font-display text-3xl font-extrabold">Which size is easier to read?</h1>
      <div className="mt-6 grid gap-tap min-[375px]:grid-cols-2">
        {choices.map((choice) => {
          const chosen = choice.easy === current;
          return (
            <button
              key={choice.title}
              type="button"
              disabled={save.isPending}
              onClick={() => {
                setError(null);
                save.mutate(choice.easy);
              }}
              className={cn(
                "flex flex-col items-start gap-3 rounded-card border-2 bg-card p-4 text-left text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pen disabled:opacity-60",
                chosen ? "border-ink" : "border-input hover:bg-accent"
              )}
            >
              <span style={{ fontSize: choice.text }} className="font-semibold leading-snug">{choice.title}</span>
              <span style={{ fontSize: choice.text }} className="leading-snug">Pick your games, then save.</span>
              <span
                aria-hidden
                style={{ minHeight: choice.button, fontSize: choice.text }}
                className="inline-flex items-center rounded-control bg-primary px-3 py-1 font-semibold text-primary-foreground"
              >
                Save my picks
              </span>
              {chosen && (
                <span className="inline-flex items-center gap-1 text-sm font-semibold">
                  <Check aria-hidden className="size-4" />
                  Chosen
                </span>
              )}
            </button>
          );
        })}
      </div>
      {error && (
        <div className="mt-4">
          <ErrorState message={error} />
        </div>
      )}
      <p className="mt-4 text-muted-foreground">You can change this any time with the Bigger text button at the top of the page.</p>
      <a
        href={next}
        className="mt-2 inline-flex min-h-11 items-center font-medium text-pen underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pen"
      >
        Continue without changing
      </a>
    </section>
  );
}
