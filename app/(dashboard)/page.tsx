"use client"

import React from "react"
import SeasonLink from "@/components/season-link"
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import CardHeaderWithLink from "@/components/card-header-link";
import { GamesStrip } from "@/components/games-strip";
import Leaderboard from "@/components/leaderboard";
import { MoreDetails } from "@/components/states/more-details";
import PointsTrend from "@/components/points-trend";
import { useYear } from "@/lib/contexts/year-context";
import { useGames } from "@/lib/api/hooks/use-games";
import { useScoreboard } from "@/lib/api/hooks/use-scoreboard";
import { useUsers } from "@/lib/api/hooks/use-users";
import { type User } from "@/db/types";
import { labelPlayer } from "@/lib/players";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/empty-state";
import { PicksCta } from "@/components/picks/picks-cta"
import { Separator } from "@/components/ui/separator";
import { PageShell, PageHeading, SectionHeading } from '@/components/page';

export default function HomePage() {
  const { year, currentYear } = useYear()
  const { data: allGames = [], isLoading: gamesLoading } = useGames(year)
  // Same query as the live strip in the layout (which hides itself on this page), so no second request.
  const { data: scoreboard } = useScoreboard(currentYear)
  const { data: users = [], isLoading: usersLoading } = useUsers(year)
  const [selectedUser, setSelectedUser] = React.useState<User | null>(null)

  // With nothing chosen yet, or a choice who is not in this year's list, default to the first user
  const effectiveUser = users.find(u => u.id === selectedUser?.id) ?? users[0] ?? null

  return (
    <PageShell>
      <PageHeading title="Big George's Football Pool" />
      <PicksCta />
      {!gamesLoading && allGames.length === 0 ? (
        <EmptyState title="No games yet for this season." />
      ) : (
        <GamesStrip key={year} games={allGames} live={year === currentYear ? scoreboard?.games : undefined} />
      )}
      <Card>
        <CardHeaderWithLink title="Leaderboard" href="/leaderboard" />
        <CardContent className="flex flex-col gap-4">
          <Leaderboard userCount={5} />
          <Separator />
          <SectionHeading level={3}>View your picks</SectionHeading>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <Select
              defaultValue={effectiveUser?.id}
              onValueChange={(value) => {
                const user = users.find(u => u.id === value)
                setSelectedUser(user || null)
              }}
            >
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Select a person" />
              </SelectTrigger>
              <SelectContent>
                {users.map(user => (
                  <SelectItem key={user.id} value={user.id}>{labelPlayer(user.name, user.isHidden)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {effectiveUser ? (
              <Button asChild>
                <SeasonLink href={`/leaderboard/${effectiveUser.id}`}>View Picks</SeasonLink>
              </Button>
            ) : (
              <Button disabled>View Picks</Button>
            )}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeaderWithLink title="Points Trend" href="/trends" />
        <CardContent>
          <MoreDetails label="More: points trend">
            <PointsTrend miniature={true} />
          </MoreDetails>
        </CardContent>
      </Card>
    </PageShell>
  );
}
