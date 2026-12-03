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
      {totalGames > 0 && <div className="flex flex-col gap-2 sm:flex-row">
            
            <Select
              value={sortBy}
              onValueChange={(value: 'total' | 'max') => setSortBy(value)}
            >
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="total">Total Points</SelectItem>
                <SelectItem value="max">Max Points</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={gameCount?.toString() || "-1"}
              onValueChange={(value) => {
                if (value === "-1") {
                  setGameCount(undefined)
                  return
                }
                setGameCount(parseInt(value))
              }}
            >
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Select game count" />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: totalGames - 1 }, (_, i) => i + 1).map((num) => (
                  <SelectItem key={num} value={num.toString()}>
                    {num > 1 ? `First ${num} Games` : "First Game"}
                  </SelectItem>
                ))}
                <SelectItem value="-1">All Games</SelectItem>
              </SelectContent>
            </Select>
      </div>}
      <div className="max-w-3xl"><Leaderboard gameCount={gameCount} sortBy={sortBy} /></div>
    </PageShell>
  )
}
