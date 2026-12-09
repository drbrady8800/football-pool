"use client";

import { ALargeSmall, Check } from "lucide-react";

import { useEasyMode } from "@/components/easy-mode/easy-mode-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// The label names the setting in words and the pressed state is shown by a check and a dark fill,
// not by color alone. Disabled while a save is in flight so two taps cannot race.
export function EasyModeToggle({ className, label = "Bigger text" }: { className?: string; label?: string }) {
  const { easy, setEasy, pending } = useEasyMode();
  return (
    <Button
      type="button"
      variant="outline"
      size="compact"
      aria-label={label}
      aria-pressed={easy}
      disabled={pending}
      onClick={() => setEasy(!easy)}
      className={cn("h-11 min-w-11 gap-2 px-0 py-0 sm:px-4", easy && "border-ink bg-ink text-primary-foreground hover:bg-ink/90 hover:text-primary-foreground", className)}
    >
      {easy ? <Check aria-hidden className="size-5" /> : <ALargeSmall aria-hidden className="size-5" />}
      {/* Icon only on phones to keep the header from overflowing; the name stays for screen readers. */}
      <span className="sr-only sm:not-sr-only">{label}</span>
    </Button>
  );
}
