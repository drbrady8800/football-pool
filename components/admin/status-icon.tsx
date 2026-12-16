import { Check, Minus, X } from "lucide-react";

import { cn } from "@/lib/utils";

export type Status = "yes" | "no" | "partial";

const LOOK: Record<Status, { Icon: typeof Check; className: string }> = {
  yes: { Icon: Check, className: "text-turf" },
  no: { Icon: X, className: "text-miss" },
  partial: { Icon: Minus, className: "text-goldenrod" }
};

// A big green check, red X or yellow dash with a short word under it, so colour is never the only clue.
export function StatusIcon({ state, caption }: { state: Status; caption: string }) {
  const { Icon, className } = LOOK[state];
  return (
    <span className="inline-flex flex-col items-center gap-0.5">
      <Icon className={cn("h-8 w-8 shrink-0", className)} strokeWidth={3.5} aria-hidden />
      <span className="text-xs text-muted-foreground">{caption}</span>
    </span>
  );
}
