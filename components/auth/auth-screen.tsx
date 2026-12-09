import type { ReactNode } from "react";

import { EasyModeToggle } from "@/components/easy-mode/easy-mode-toggle";
import { Sticker } from "@/components/ui/sticker";

const scoringLines: { round: string; points: ReactNode }[] = [
  { round: "Bowl game", points: "1 point" },
  { round: "Quarterfinal", points: "2 points" },
  { round: "Semifinal", points: "3 points" },
  { round: "Championship", points: <strong>4 points</strong> }
];

type AuthScreenProps = {
  scoring?: boolean;
  // Pinned to the top right of the white side (the account button on /welcome).
  corner?: ReactNode;
  children: ReactNode;
};

export function AuthScreen({ scoring = false, corner, children }: AuthScreenProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground lg:flex-row easy:flex-col">
      <section className="bg-goldenrod p-6 lg:flex lg:w-5/12 lg:flex-col lg:justify-between lg:p-12">
        <div>
          <p className="text-hero font-display leading-[0.95] font-bold text-balance" style={{ fontStretch: "85%" }}>
            Big George&apos;s Football Pool
          </p>
          <Sticker variant="star" size="lg" className="mt-4" />
        </div>
        {scoring && (
          <dl className="hidden max-w-sm space-y-2 text-lg lg:block">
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
      <main className="relative flex flex-1 flex-col p-6 lg:w-7/12 lg:flex-row lg:items-center lg:p-12 lg:pl-16">
        <div className="mb-2 flex items-center justify-end gap-2 lg:absolute lg:top-4 lg:right-4 lg:mb-0">
          <EasyModeToggle />
          {corner}
        </div>
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
