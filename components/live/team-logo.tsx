"use client";
import { useState } from "react";

import { cn } from "@/lib/utils";

// ESPN serves both schemes; http:// is blocked as mixed content.
const secure = (url: string) => url.replace(/^http:\/\//, "https://");

export function TeamLogo({ url, abbreviation, className }: { url: string | null; abbreviation: string; className?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const src = url ? secure(url) : null;
  const box = cn("flex size-8 shrink-0 items-center justify-center rounded-full border border-border", className);
  if (!src || failedUrl === src) {
    return (
      <span aria-hidden className={cn(box, "bg-drained font-display text-xs font-bold text-drained-foreground")}>
        {abbreviation.slice(0, 3)}
      </span>
    );
  }
  return (
    <span aria-hidden className={cn(box, "bg-card")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" width={24} height={24} loading="lazy" className="size-6 object-contain" onError={() => setFailedUrl(src)} />
    </span>
  );
}
