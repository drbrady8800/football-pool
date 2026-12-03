"use client";

import { Button } from "@/components/ui/button";
import type { ClearedGamePick } from "@/lib/pick-sheet";
import { clearedPickMessage } from "@/lib/user-bracket";

// Picks removed because an earlier pick changed are always named, never dropped silently.
export function ClearedNotice({
  cleared, teamName, onDismiss
}: { cleared: ClearedGamePick[]; teamName: (id: string) => string; onDismiss: () => void }) {
  // always mounted, so a screen reader announces the text when it appears
  if (cleared.length === 0) return <div role="status" />;
  return (
    <div role="status" className="flex flex-col items-start gap-2 border-l-4 border-miss bg-card py-2 pl-3 pr-2">
      {cleared.map((c) => (
        <p key={c.gameId} className="text-base">{clearedPickMessage(c, teamName(c.team))}</p>
      ))}
      <Button type="button" variant="outline" className="min-h-11" onClick={onDismiss}>OK</Button>
    </div>
  );
}
