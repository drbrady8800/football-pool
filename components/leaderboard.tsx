"use client"
import SeasonLink from "@/components/season-link"
import React, { useState } from "react"
import { useEasyMode } from "@/components/easy-mode/easy-mode-provider"
import { Button } from "@/components/ui/button"

import { ArrowDown, ArrowUp, Ban, Trophy } from "lucide-react"
import { Sticker } from "@/components/ui/sticker"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { HiddenMark } from "@/components/hidden-mark"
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
          className="flex items-center justify-between p-4 rounded-control border bg-card"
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
    <div id={listId} className={condensed ? "space-y-2" : "space-y-4"}>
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
              <div className={`flex items-center justify-between gap-2 border bg-card hover:bg-accent/50 transition-colors rounded-control cursor-pointer ${condensed ? "px-3 py-2" : "p-3 sm:p-4"}`}>
                <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
                    <span className="text-sm font-bold tabular-nums">
                      {displayRank}
                    </span>
                  </div>
                  <Avatar className={`hidden h-10 w-10 ${condensed ? "" : "md:block"}`}>
                    <AvatarFallback className="avatar-ring bg-card font-bold text-pen">{standing.name[0]}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="flex min-w-0 items-center gap-2 font-semibold"><span className="truncate">{standing.name}</span>{standing.isHidden && <HiddenMark />}</p>
                    {projection?.[standing.userId] && <Projection {...projection[standing.userId]} />}
                    {!condensed && standing.predictedTotal != null && (
                      <p className={`truncate text-sm text-muted-foreground ${fold}`}>
                        Tiebreaker {standing.predictedTotal}
                        {finalTotal !== null && `, off by ${Math.abs(standing.predictedTotal - finalTotal)}`}
                      </p>
                    )}
                  </div>
                  {isInFirstPlace && !condensed && (
                    <Sticker variant="crown" label="First place" className="shrink-0" />
                  )}
                  {isInLastPlace && !condensed && (
                    <Sticker variant="bowl" label="Last place" className="shrink-0" />
                  )}
                </div>

                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Badge 
                    variant={isInFirstPlace ? "success" : "outline"}
                    className="text-sm"
                  >
                    {standing.points} {standing.points === 1 ? "point" : "points"}
                  </Badge>
                  {standing.maxPoints && !allGameCompleted && (
                    <Badge 
                      variant="outline"
                      className={`text-sm ${foldMax}`}
                    >
                      Max: {standing.maxPoints} {standing.maxPoints === 1 ? "point" : "points"}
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
