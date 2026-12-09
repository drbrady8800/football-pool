import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { YearLink } from "@/components/year-link";
import { redirect } from "next/navigation";

import { AuthScreen } from "@/components/auth/auth-screen";
import { ChoosePlayer } from "@/components/auth/choose-player";
import { HeaderUserButton } from "@/components/auth/header-user-button";
import { loadPicksWindow } from "@/db/utils/pick-lock";
import { listPlayerRows } from "@/db/utils/pool-users";
import { EASY_COOKIE, parseEasyCookie } from "@/lib/easy-mode";
import { claimablePlayers, safeReturnPath } from "@/lib/access";
import { currentSeason } from "@/lib/server/current-season";
import { getViewer } from "@/lib/server/viewer";

export const metadata = {
  title: "Choose your player in Big George's Football Pool"
};

type WelcomeProps = { searchParams: Promise<{ from?: string | string[] }> };

// Signed out → sign in and come back; a player already → home; otherwise the claim screen.
export default async function WelcomePage({ searchParams }: WelcomeProps) {
  const viewer = await getViewer();
  if (viewer.state === "signed_out") return (await auth()).redirectToSignIn();
  const { from } = await searchParams;
  const returnTo = safeReturnPath(typeof from === "string" ? from : null);
  if (viewer.state === "player") redirect(`/continue?to=${encodeURIComponent(returnTo)}`);

  const [rows, window] = await Promise.all([listPlayerRows(), loadPicksWindow(currentSeason())]);
  const players = claimablePlayers(rows);
  // While picks are open the pick gate sends every page back here, so the link would loop.
  const gated = window.state === "open";
  const easyOn = parseEasyCookie((await cookies()).get(EASY_COOKIE)?.value);

  return (
    <AuthScreen corner={<HeaderUserButton playerId={null} />}>
      <ChoosePlayer players={players} returnTo={returnTo} easyOn={easyOn} />
      {!gated && (
        <YearLink
          href={returnTo}
          className="mt-6 inline-flex min-h-11 items-center font-medium text-pen underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pen"
        >
          Back to the results
        </YearLink>
      )}
    </AuthScreen>
  );
}
