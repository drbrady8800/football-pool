"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { safeReturnPath } from "@/lib/access";
import { useYearHref } from "@/lib/contexts/year-context";

function JoinLink({ from }: { from?: string }) {
  const yearHref = useYearHref();
  const back = safeReturnPath(yearHref(from ?? "/"));
  const href = back === "/" ? "/welcome" : `/welcome?from=${encodeURIComponent(back)}`;
  return (
    <Link
      href={href}
      className="font-medium text-pen underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pen"
    >
      Choose your player to join the pool
    </Link>
  );
}

function JoinLinkHere() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return <JoinLink from={`${pathname}${search ? `?${search}` : ""}`} />;
}

// Signed in but not yet a player: the pages stay readable; this points the way in.
export function JoinBanner() {
  return (
    <div className="rounded-control border border-l-4 border-l-pen bg-background px-4 py-3 text-sm">
      <Suspense fallback={<JoinLink />}>
        <JoinLinkHere />
      </Suspense>
    </div>
  );
}
