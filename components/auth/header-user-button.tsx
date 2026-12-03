"use client";

import { UserButton } from "@clerk/nextjs";
import { History, ListChecks } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { signInHref } from "@/lib/access";
import { useYearHref } from "@/lib/contexts/year-context";

const avatar = { elements: { avatarBox: { width: "2rem", height: "2rem" } } };

// 32px avatar in a 44px box; the skeleton holds the same space while Clerk loads.
export function HeaderUserButton({ playerId }: { playerId: string | null }) {
  const yearHref = useYearHref();
  return (
    <div className="flex h-11 w-11 items-center justify-center">
      <UserButton appearance={avatar} fallback={<Skeleton className="h-8 w-8 rounded-full" />}>
        {playerId && (
          <UserButton.MenuItems>
            <UserButton.Link
              label="Your picks"
              labelIcon={<ListChecks className="h-4 w-4" />}
              href={yearHref(`/leaderboard/${playerId}`)}
            />
            <UserButton.Link
              label="My history"
              labelIcon={<History className="h-4 w-4" />}
              href={yearHref(`/leaderboard/${playerId}#history`)}
            />
          </UserButton.MenuItems>
        )}
      </UserButton>
    </div>
  );
}

function SignInLink({ from }: { from?: string }) {
  const yearHref = useYearHref();
  const href = signInHref(yearHref(from ?? "/"));
  return (
    <Button asChild className="h-11 sm:h-10">
      <Link href={href}>Sign in</Link>
    </Button>
  );
}

function SignInLinkHere() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return <SignInLink from={`${pathname}${search ? `?${search}` : ""}`} />;
}

// A plain link, so it works before the page hydrates; it comes back here after signing in.
export function HeaderSignInButton() {
  return (
    <Suspense fallback={<SignInLink />}>
      <SignInLinkHere />
    </Suspense>
  );
}
