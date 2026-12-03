"use client";
import { MoreDetails } from "@/components/states/more-details";
import SeasonLink from "@/components/season-link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getRound } from "@/lib/cfp";
import { type Overlap, type PassPlan } from "@/lib/compare";
import { encodeScenario } from "@/lib/scenario";
import { type ScoringGame } from "@/lib/scoring";

const ROUND_NAMES = { first: "First Round", quarterfinal: "Quarterfinal", semifinal: "Semifinal", championship: "Championship" } as const;
const pts = (n: number) => `${n} ${n === 1 ? "pt" : "pts"}`;

type Props = {
  opponentName: string;
  plan: PassPlan;
  overlap: Overlap;
  theyCanPass: boolean | null; // from passPlan(data, them, me): only needed when I lead
  games: ScoringGame[];
  teamName: (id: string) => string;
};

// "You and Amy agree on 22 of 31 games. You differ on 9. 3 are still to play, worth up to 10 pts. On the 6 finished, you gained 2 pts and Amy gained 4 pts."
function overlapText(name: string, o: Overlap): string[] {
  const out = [`You and ${name} agree on ${o.agree} of ${o.games} ${o.games === 1 ? "game" : "games"}.`];
  if (o.differ === 0) return out;
  out.push(`You differ on ${o.differ}.`);
  out.push(o.undecided === 0 ? "None of those are still to play." : `${o.undecided} ${o.undecided === 1 ? "is" : "are"} still to play, worth up to ${pts(o.atStake)}.`);
  if (o.decided > 0) out.push(`On the ${o.decided} finished, you gained ${pts(o.gained.me)} and ${name} gained ${pts(o.gained.them)}.`);
  return out;
}

export function PassSummary({ opponentName, plan, overlap, theyCanPass, games, teamName }: Props) {
  const gameName = (id: string) => {
    const g = games.find((x) => x.id === id);
    return g?.cfpSlot != null ? `the ${ROUND_NAMES[getRound(g.cfpSlot)]}` : `the ${g?.name ?? "game"}`;
  };
  const { gap, outlook } = plan;
  let lead: string;
  let follow: string | null = null;
  if (outlook === "ahead") {
    lead = `You lead ${opponentName} by ${-gap}.`;
    follow = theyCanPass === null ? null : theyCanPass ? `${opponentName} can still pass you.` : `${opponentName} can't catch you.`;
  } else if (outlook === "out-of-reach") {
    lead = `${opponentName} is out of reach. Even if every game goes your way, you finish ${gap - plan.bestSwing} behind.`;
  } else {
    lead = gap === 0 ? `You are tied with ${opponentName}.` : `${opponentName} leads you by ${gap}.`;
    if (gap !== 0) follow = `You can still ${outlook === "can-pass" ? "pass" : "tie"} ${opponentName}.`;
  }
  const hasNeeds = (outlook === "can-pass" || outlook === "can-tie") && (plan.needed.length > 0 || plan.needsTiebreak);
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-4">
        <p className="max-w-prose text-lg">
          <span className="font-semibold">{lead}</span> {follow}
        </p>
        <p className="max-w-prose">{overlapText(opponentName, overlap).join(" ")}</p>
        {hasNeeds && (
          <div className="flex flex-col gap-2">
            <p className="font-semibold">You need:</p>
            <ul className="list-disc pl-5">
              {plan.needed.map((n) => (
                <li key={n.gameId}>{teamName(n.teamId)} to win {gameName(n.gameId)} ({pts(n.pointValue)})</li>
              ))}
              {plan.needsTiebreak && <li>a closer tiebreaker guess than {opponentName}&apos;s</li>}
            </ul>
            {plan.needed.length > 0 && (
              <Button asChild variant="outline" className="tap-target w-fit">
                <SeasonLink href={`/predictions?${encodeScenario(plan.scenario)}`}>Try it in What if</SeasonLink>
              </Button>
            )}
          </div>
        )}
        {outlook !== "ahead" && (
          <MoreDetails><p className="text-sm text-muted-foreground">Most you can gain on {opponentName}: {pts(plan.bestSwing)}</p></MoreDetails>
        )}
      </CardContent>
    </Card>
  );
}
