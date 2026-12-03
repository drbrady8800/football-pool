"use client"
import SeasonLink from "@/components/season-link"
import React, { useState } from "react"
import { useEasyMode } from "@/components/easy-mode/easy-mode-provider"
import { Button } from "@/components/ui/button"

import { ArrowDown, ArrowUp, Ban, Trophy } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { useYear } from "@/lib/contexts/year-context"
import { useStandings } from "@/lib/api/hooks/use-standings"
import { useSeasonScoring } from "@/lib/api/hooks/use-scoring"
import { getChampionshipTotal, rankByPoints } from "@/lib/scoring"
import { type Standing } from "@/lib/types"
import { isLastPlace, isFirstPlace, hasSpread } from '@/lib/utils';

interface LeaderboardProps {
  condensed?: boolean;
  gameCount?: number;
  userCount?: number;
  standingsOverride?: Array<Standing>;
  loading?: boolean;
  sortBy?: 'total' | 'max';
  // What if: how far each player moves and whether first place is settled
  projection?: Record<string, { move: number; outlook: "clinched" | "eliminated" | null }>;
  visibleIds?: Set<string>; // show only these rows (ranks still count everyone)
}

function Projection({ move, outlook }: { move: number; outlook: "clinched" | "eliminated" | null }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-sm font-semibold">
      {move > 0 && <span className="flex items-center gap-1 text-turf"><ArrowUp aria-hidden className="size-4" />Up {move}</span>}
      {move < 0 && <span className="flex items-center gap-1 text-miss"><ArrowDown aria-hidden className="size-4" />Down {-move}</span>}
      {outlook === "clinched" && <span className="flex items-center gap-1 text-turf"><Trophy aria-hidden className="size-4" />Clinched 1st</span>}
      {outlook === "eliminated" && <span className="flex items-center gap-1 text-miss"><Ban aria-hidden className="size-4" />Can&apos;t win</span>}
    </p>
  )
}

function LeaderboardSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {[...Array(count)].map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between p-4 rounded-lg border bg-card"
        >
          <div className="flex items-center gap-4">
            <Skeleton className="w-8 h-8 rounded-full" />
            <Skeleton className="hidden md:block h-10 w-10 rounded-full" />
            <div>
              <Skeleton className="h-5 w-24" />
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Skeleton className="h-6 w-20" />
            <Skeleton className="h-6 w-24" />
          </div>
        </div>
      ))}
    </div>
  )
}

export default function Leaderboard({ 
  condensed,
  gameCount, 
  userCount,
  standingsOverride,
  loading: loadingProp = false,
  sortBy = 'total',
  projection,
  visibleIds
}: LeaderboardProps) {
  const { year } = useYear()
  const { easy } = useEasyMode()
  // Bigger text and buttons: tiebreaker and max points start folded, behind one button under the list.
  const [more, setMore] = useState(false)
  const fold = easy && !more ? "hidden" : ""
  const foldMax = sortBy === "max" ? "" : fold
  const listId = React.useId()
  const { data: standings = [], isLoading: standingsLoading } = useStandings(year, gameCount)

  const scoring = useSeasonScoring(year)
  const finalTotal = scoring.data ? getChampionshipTotal(scoring.data.games) : null

  const allGameCompleted = standings.every(standing => standing.maxPoints === standing.points);
  
  const displayStandings = standingsOverride || standings;
  const isLoading = loadingProp || standingsLoading;

  if (isLoading) {
    return <LeaderboardSkeleton count={userCount ?? 5} />
  }
  if (displayStandings.length === 0) {
    return <p className="text-muted-foreground">Standings start when the first game ends.</p>
  }

  // Sort by total points to determine overall rankings
  const totalPointsStandings = [...displayStandings].sort((a, b) => b.points - a.points);
  const spread = hasSpread(displayStandings)
  const totalRanks = rankByPoints(displayStandings)
  
  // Create the sorted list based on selected sort method
  const sortedStandings = [...displayStandings].sort((a, b) => {
    if (sortBy === 'max' && a.maxPoints && b.maxPoints) {
      return b.maxPoints - a.maxPoints
    }
    return b.points - a.points
  })

  // Only offer "More" when it would reveal something.
  const hasSecondary = sortedStandings.some(
    (s) => (!condensed && s.predictedTotal != null) || (sortBy !== "max" && !!s.maxPoints && !allGameCompleted)
  )

  return (
    <div id={listId} className="space-y-4">
      {sortedStandings
        .filter((standing) => !visibleIds || visibleIds.has(standing.userId))
        .slice(0, userCount)
        .map((standing, index) => {
          // Always determine first/last place based on total points
          const isInFirstPlace = spread && isFirstPlace(standing, totalPointsStandings)
          const isInLastPlace = spread && isLastPlace(standing, totalPointsStandings)
          
          // Calculate display rank based on current sort method
          const previousPlayer = index > 0 ? sortedStandings[index - 1] : null
          const displayRank = sortBy === 'max'
            ? (previousPlayer && previousPlayer.maxPoints === standing.maxPoints
                ? sortedStandings.findIndex(s => s.maxPoints === standing.maxPoints) + 1
                : index + 1)
            : totalRanks[standing.userId].rank

          return (
            <SeasonLink
              href={`/leaderboard/${standing.userId}`}
              key={standing.userId}
              className="block"
            >
              <div className="flex items-center justify-between gap-2 p-3 sm:p-4 border bg-card hover:bg-accent/50 transition-colors rounded-lg cursor-pointer">
                <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <span className="text-sm font-bold">
                      {displayRank}
                    </span>
                  </div>
                  <Avatar className="hidden md:block h-10 w-10">
                    <AvatarImage src={`https://avatar.vercel.sh/${standing.name}`} />
                    <AvatarFallback>{standing.name[0]}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{standing.name}</p>
                    {projection?.[standing.userId] && <Projection {...projection[standing.userId]} />}
                    {!condensed && standing.predictedTotal != null && (
                      <p className={`truncate text-sm text-muted-foreground ${fold}`}>
                        Tiebreaker {standing.predictedTotal}
                        {finalTotal !== null && `, off by ${Math.abs(standing.predictedTotal - finalTotal)}`}
                      </p>
                    )}
                  </div>
                  {isInFirstPlace && !condensed && (
                    <span className="text-2xl" role="img" aria-label="Crown">
                      👑
                    </span>
                  )}
                  {isInLastPlace && !condensed && (
                    <span className="text-2xl" role="img" aria-label="Last Place">
                      🚽
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Badge 
                    variant={
                      isInFirstPlace 
                        ? "success"
                        : isInLastPlace 
                          ? "destructive" 
                          : "outline"
                    }
                    className="text-sm"
                  >
                    {standing.points} points
                  </Badge>
                  {standing.maxPoints && !allGameCompleted && (
                    <Badge 
                      variant="outline"
                      className={`text-sm ${foldMax}`}
                    >
                      Max: {standing.maxPoints} points
                    </Badge>
                  )}
                </div>
              </div>
            </SeasonLink>
          )
        })}
      {easy && hasSecondary && (
        <Button type="button" variant="outline" aria-expanded={more} aria-controls={listId} onClick={() => setMore(!more)}>
          {more ? "Less" : "More: tiebreakers and max points"}
        </Button>
      )}
    </div>
  )
}
