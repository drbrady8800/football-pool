"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

import { useYearHref } from "@/lib/contexts/year-context";

// A link to an internal page that keeps the selected year; usable from server components.
export function YearLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const yearHref = useYearHref();
  return <Link href={yearHref(href)} {...rest} />;
}
