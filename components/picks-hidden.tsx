"use client";

import { usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";

import { LockCountdown } from "@/components/lock-countdown";
import { signInHref } from "@/lib/access";
import type { PicksWindow } from "@/lib/pick-lock";

export function PicksHidden({ window }: { window: PicksWindow }) {
  const path = usePathname();
  const { isLoaded, isSignedIn } = useUser();
  return (
    <div className="flex max-w-[65ch] flex-col gap-2 border-l-4 border-drained py-1 pl-4 text-left">
      <p className="font-semibold">Everyone&apos;s picks show up when picks lock.</p>
      <LockCountdown window={window} />
      {isLoaded && !isSignedIn && (
        <a className="w-fit text-ink underline underline-offset-4" href={signInHref(path)}>
          Sign in to make your own picks
        </a>
      )}
    </div>
  );
}
