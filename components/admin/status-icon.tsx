import { Check, Minus, X } from "lucide-react";

import { cn } from "@/lib/utils";

export type Status = "yes" | "no" | "partial";

const LOOK: Record<Status, { Icon: typeof Check; className: string; word: string }> = {
  yes: { Icon: Check, className: "text-turf", word: "yes" },
  no: { Icon: X, className: "text-miss", word: "no" },
  partial: { Icon: Minus, className: "text-goldenrod", word: "draft" }
};

// A green check, red X or yellow dash with its words beside it, so colour is never the only clue.
export function StatusIcon({ state, label }: { state: Status; label: string }) {
  const { Icon, className, word } = LOOK[state];
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <Icon className={cn("h-4 w-4 shrink-0", className)} strokeWidth={3} aria-hidden />
      <span>
        {label}
        <span className="sr-only">: {word}</span>
      </span>
    </span>
  );
}
