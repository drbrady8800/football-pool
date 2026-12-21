import { Bot } from "lucide-react";

import { cn } from "@/lib/utils";

// A small marker for a hidden player. It only ever renders for a viewer who was sent the flag,
// i.e. someone in HIDDEN_PLAYER_VIEWERS: everyone else never receives hidden players at all.
export function HiddenMark({ className }: { className?: string }) {
  return (
    <span
      title="Hidden player: only people on the viewer list can see this player"
      className={cn("inline-flex shrink-0 items-center gap-1 rounded-pill border border-input px-1.5 py-px align-middle text-xs font-medium text-muted-foreground", className)}
    >
      <Bot aria-hidden className="size-3" />
      Hidden
    </span>
  );
}
