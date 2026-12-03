"use client";

import { useId, useState } from "react";

import { useEasyMode } from "@/components/easy-mode/easy-mode-provider";
import { Button } from "@/components/ui/button";

// Normal mode shows the detail. Bigger text and buttons folds it behind a word button, so the
// page stays one short column; the detail is not removed, only closed.
export function MoreDetails({ label = "More", children }: { label?: string; children: React.ReactNode }) {
  const { easy } = useEasyMode();
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!easy) return <>{children}</>;
  return (
    <div className="flex flex-col items-start gap-tap">
      <Button type="button" variant="outline" className="tap-target h-auto max-w-full whitespace-normal text-left" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {open ? "Less" : label}
      </Button>
      <div id={id} hidden={!open} className="w-full">
        {children}
      </div>
    </div>
  );
}
