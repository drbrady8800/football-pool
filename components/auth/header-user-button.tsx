"use client";

import { UserButton } from "@clerk/nextjs";
import { History, ListChecks, Square, SquareCheck } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useSyncExternalStore } from "react";

import { useEasyMode } from "@/components/easy-mode/easy-mode-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { signInHref } from "@/lib/access";
import { usePickSheet } from "@/lib/api/hooks/use-pick-sheet";
import { useYear, useYearHref } from "@/lib/contexts/year-context";

const avatar = { elements: { avatarBox: { width: "var(--tap)", height: "var(--tap)" } } };

const subscribe = () => () => {};
// False on the server and during hydration, true afterwards.
function useMounted() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

// avatar fills the tap-target box; the skeleton holds the same space while Clerk loads.
export function HeaderUserButton({ playerId }: { playerId: string | null }) {
  const yearHref = useYearHref();
  const { easy, setEasy } = useEasyMode();
  const { currentYear } = useYear();
  const sheet = usePickSheet(currentYear, !!playerId);
  const d = sheet.data;
  const started = !!d && (d.picks.length > 0 || d.score !== null);
  const pickState = !d || d.window.state === "none" ? "" : d.submitted ? " (submitted)"
    : d.window.state === "locked" ? " (not entered)" : started ? " (draft, not submitted)" : "";
  // Clerk adds a host node on the client only when it is already loaded, so the first client render
  // would not match the server HTML. Show the same skeleton until mounted.
  const mounted = useMounted();
  if (!mounted) {
    return (
      <div className="tap-target flex items-center justify-center">
        <Skeleton className="size-11 rounded-full" />
      </div>
    );
  }
  return (
    <div className="tap-target flex items-center justify-center">
      <UserButton appearance={avatar} fallback={<Skeleton className="size-11 rounded-full" />}>
        <UserButton.MenuItems>
          {playerId && (
            <UserButton.Link
              label={`Your picks${pickState}`}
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
    <Button asChild className="h-11 px-4 py-0">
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
    <Suspense fallback={<SignInLink label={label} />}>
      <SignInLinkHere label={label} />
    </Suspense>
  );
}
