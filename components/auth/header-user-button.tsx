"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { ListChecks } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const avatar = { elements: { avatarBox: { width: "2rem", height: "2rem" } } };

// 32px avatar in a 44px box; the skeleton holds the same space while Clerk loads.
export function HeaderUserButton({ playerId }: { playerId: string | null }) {
  return (
    <div className="flex h-11 w-11 items-center justify-center">
      <UserButton appearance={avatar} fallback={<Skeleton className="h-8 w-8 rounded-full" />}>
        {playerId && (
          <UserButton.MenuItems>
            <UserButton.Link
              label="Your picks"
              labelIcon={<ListChecks className="h-4 w-4" />}
              href={`/leaderboard/${playerId}`}
            />
          </UserButton.MenuItems>
        )}
      </UserButton>
    </div>
  );
}

// Clerk sends the visitor to /sign-in with the current URL to come back to.
export function HeaderSignInButton() {
  return (
    <SignInButton>
      <Button className="h-10">Sign in</Button>
    </SignInButton>
  );
}
