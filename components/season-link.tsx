"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

import { useYearHref } from "@/lib/contexts/year-context";

// A real link that keeps the season being viewed, unless the href already names one.
export default function SeasonLink({ href, ...rest }: ComponentProps<typeof Link>) {
  const yearHref = useYearHref();
  const keep = typeof href === "string" && !/[?&]year=/.test(href);
  return <Link href={keep ? yearHref(href) : href} {...rest} />;
}
