"use client";

import { UserButton } from "@clerk/nextjs";
import { History, ListChecks, Square, SquareCheck } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { EasyModeToggle } from "@/components/easy-mode/easy-mode-toggle";
import { useEasyMode } from "@/components/easy-mode/easy-mode-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { signInHref } from "@/lib/access";
import { useYearHref } from "@/lib/contexts/year-context";

const avatar = { elements: { avatarBox: { width: "2rem", height: "2rem" } } };

// 32px avatar in a 44px box; the skeleton holds the same space while Clerk loads.
export function HeaderUserButton({ playerId }: { playerId: string | null }) {
  const yearHref = useYearHref();
  const { easy, setEasy } = useEasyMode();
  return (
    <div className="flex h-11 w-11 items-center justify-center">
      <UserButton appearance={avatar} fallback={<Skeleton className="h-8 w-8 rounded-full" />}>
        <UserButton.MenuItems>
          {playerId && (
            <UserButton.Link
              label="Your picks"
              labelIcon={<ListChecks className="h-4 w-4" />}
              href={yearHref("/picks")}
            />
          )}
          {playerId && (
            <UserButton.Link
              label="My history"
              labelIcon={<History className="h-4 w-4" />}
              href={yearHref(`/leaderboard/${playerId}#history`)}
            />
          )}
          <UserButton.Action
            label={`Bigger text and buttons: ${easy ? "on" : "off"}`}
            labelIcon={easy ? <SquareCheck className="h-4 w-4" /> : <Square className="h-4 w-4" />}
            onClick={() => setEasy(!easy)}
          />
        </UserButton.MenuItems>
      </UserButton>
    </div>
  );
}

function SignInLink({ from, label = "Sign in" }: { from?: string; label?: string }) {
  const yearHref = useYearHref();
  const href = signInHref(yearHref(from ?? "/"));
  return (
    <Button asChild>
      <Link href={href}>{label}</Link>
    </Button>
  );
}

function SignInLinkHere({ label }: { label?: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return <SignInLink from={`${pathname}${search ? `?${search}` : ""}`} label={label} />;
}

// A plain link, so it works before the page hydrates; it comes back here after signing in.
export function HeaderSignInButton({ label }: { label?: string } = {}) {
  return (
    <>
      {/* From sm up; below that the same switch lives at the bottom of the menu sheet. */}
      <EasyModeToggle className="hidden sm:inline-flex" />
      <Suspense fallback={<SignInLink label={label} />}>
        <SignInLinkHere label={label} />
      </Suspense>
    </>
  );
}
