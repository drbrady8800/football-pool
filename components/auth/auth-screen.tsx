import type { ReactNode } from "react";

import { PenCircle } from "@/components/auth/pen-circle";
import { sofia } from "@/lib/fonts";
import { cn } from "@/lib/utils";

const scoringLines: { round: string; points: ReactNode }[] = [
  { round: "Bowl game", points: "1 point" },
  { round: "Quarterfinal", points: "2 points" },
  { round: "Semifinal", points: "3 points" },
  { round: "Championship", points: <PenCircle delayMs={300} durationMs={700}>4 points</PenCircle> }
];

type AuthScreenProps = {
  scoring?: boolean;
  // Pinned to the top right of the white side (the account button on /welcome).
  corner?: ReactNode;
  children: ReactNode;
};

export function AuthScreen({ scoring = false, corner, children }: AuthScreenProps) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#020817] lg:flex-row">
      <section className="bg-goldenrod p-6 lg:flex lg:w-5/12 lg:flex-col lg:justify-between lg:p-12">
        <p
          className={cn(
            sofia.className,
            "text-[clamp(2.75rem,9vw,5.5rem)] leading-[0.9] font-extrabold text-balance"
          )}
        >
          Big George&apos;s Football Pool
        </p>
        {scoring && (
          <dl className="hidden max-w-sm space-y-2 text-[18px] lg:block">
            {scoringLines.map(({ round, points }) => (
              <div key={round} className="flex items-baseline gap-2">
                <dt className="flex flex-1 items-baseline gap-2 after:flex-1 after:border-b-2 after:border-dotted after:border-current after:content-['']">
                  {round}
                </dt>
                <dd>{points}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      <main className="relative flex-1 p-6 lg:flex lg:w-7/12 lg:items-center lg:p-12 lg:pl-16">
        {corner && <div className="absolute top-2 right-2 lg:top-4 lg:right-4">{corner}</div>}
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
