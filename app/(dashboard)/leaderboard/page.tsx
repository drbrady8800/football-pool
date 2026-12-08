"use client"
import React from "react"
import { PageShell, PageHeading } from "@/components/page"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import Leaderboard from "@/components/leaderboard"
import { useYear } from "@/lib/contexts/year-context"
import { useGames } from "@/lib/api/hooks/use-games"

export default function LeaderboardPage() {
  const { year } = useYear()
  const { data: games = [] } = useGames(year)
  const [gameCount, setGameCount] = React.useState<number | undefined>()
  const [sortBy, setSortBy] = React.useState<'total' | 'max'>('total')

  const totalGames = games.filter(game => game.isComplete).length
  
  return (
    <PageShell>
      <PageHeading title="Leaderboard" />
      {totalGames > 0 && (
        // Side by side even on phones, each with a short label, so the standings start higher.
        <div className="grid grid-cols-2 gap-3 easy:grid-cols-1 sm:flex">
          <div className="flex min-w-0 flex-col gap-1">
            <span id="lb-sort" className="text-sm text-muted-foreground">Sort by</span>
            <Select value={sortBy} onValueChange={(value: 'total' | 'max') => setSortBy(value)}>
              <SelectTrigger aria-labelledby="lb-sort" className="w-full sm:w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="total">Total points</SelectItem>
                <SelectItem value="max">Max points</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <span id="lb-games" className="text-sm text-muted-foreground">Games counted</span>
            <Select
              value={gameCount?.toString() || "-1"}
              onValueChange={(value) => setGameCount(value === "-1" ? undefined : parseInt(value))}
            >
              <SelectTrigger aria-labelledby="lb-games" className="w-full sm:w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: totalGames - 1 }, (_, i) => i + 1).map((num) => (
                  <SelectItem key={num} value={num.toString()}>
                    {num > 1 ? `First ${num} games` : "First game"}
                  </SelectItem>
                ))}
                <SelectItem value="-1">All games</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
      <Leaderboard gameCount={gameCount} sortBy={sortBy} />
    </PageShell>
  )
}
