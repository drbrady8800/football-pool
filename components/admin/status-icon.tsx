import { Check, Minus, X } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type Status = "yes" | "no" | "partial";

const LOOK: Record<Status, { Icon: typeof Check; className: string }> = {
  yes: { Icon: Check, className: "bg-turf/20 text-turf" },
  no: { Icon: X, className: "bg-miss/20 text-miss" },
  partial: { Icon: Minus, className: "bg-goldenrod/25 text-goldenrod" }
};

// A check, X or dash in a soft green, red or yellow circle. The words show on hover or focus
// and are read out by screen readers, so colour is never the only clue.
export function StatusIcon({ state, label }: { state: Status; label: string }) {
  const { Icon, className } = LOOK[state];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label={label}
          tabIndex={0}
          className={cn("mx-auto flex h-10 w-10 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
        >
          <Icon className="h-6 w-6" strokeWidth={3.5} aria-hidden />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
