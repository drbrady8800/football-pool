import * as React from "react";

import { cn } from "@/lib/utils";

// The one frame every page sits in: a single gutter (matched by the header), the
// bottom padding, one max width, centred. `narrow` is for forms and reading pages.
// The header lines up with the page: the same gutter and the same max width.
export const PAGE_GUTTER = "px-4 sm:px-6 lg:px-8";
export const PAGE_MAX = "max-w-6xl";

export function PageShell({
  narrow = false,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { narrow?: boolean }) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full min-w-0 flex-col gap-4 pb-8 md:gap-6", PAGE_GUTTER,
        narrow ? "max-w-3xl" : PAGE_MAX,
        className
      )}
      {...props}
    />
  );
}
