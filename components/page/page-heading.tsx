import * as React from "react";

import { cn } from "@/lib/utils";

// The page's one h1. Title on the left; description under it; actions (filters,
// buttons) wrap beside it when there is room and drop below it when there is not.
export function PageHeading({
  title,
  description,
  actions,
  className
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3", className)}>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
        {description && <p className="max-w-prose text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap">{actions}</div>}
    </div>
  );
}

// A section inside a page: h2 by default, h3 (`level={3}`) for a step below it.
export function SectionHeading({
  level = 2,
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement> & { level?: 2 | 3 }) {
  const Tag = level === 2 ? "h2" : "h3";
  return (
    <Tag
      className={cn("font-display font-bold", level === 2 ? "text-2xl" : "text-xl", className)}
      {...props}
    />
  );
}
