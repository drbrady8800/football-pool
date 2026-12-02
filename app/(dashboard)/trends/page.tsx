"use client"

import React from "react"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import PointsTrend from "@/components/points-trend"
import MultiSelect from "@/components/multi-select"
import { useUsers } from "@/lib/api/hooks/use-users"

interface Player {
  value: string
  label: string
};

export default function StatsPage() {
  const { data: users = [] } = useUsers()
  const [selectedPlayers, setSelectedPlayers] = React.useState<string[]>([])
  
  const players = React.useMemo(() => {
    return users.map(user => ({
      value: user.id,
      label: user.name
    }))
  }, [users])
  
  const allPlayerIds = React.useMemo(() => users.map(user => user.id), [users])
  // With none chosen (initially, or after clearing all), show every player
  const effectivePlayers = selectedPlayers.length ? selectedPlayers : allPlayerIds

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 gap-24">
        <CardTitle className="shrink-0">Standings Over Time</CardTitle>
        <MultiSelect
          className="max-w-[700px] hidden md:block"
          placeholder="Select players..."
          selected={effectivePlayers}
          options={players}
          onChange={setSelectedPlayers}
        />
      </CardHeader>
      <CardContent>
        <PointsTrend selectedPlayers={effectivePlayers} />
        <MultiSelect
          className="max-w-[700px] pt-8 block md:hidden"
          placeholder="Select players..."
          selected={effectivePlayers}
          options={players}
          onChange={setSelectedPlayers}
        />
      </CardContent>
    </Card>
  )
}