"use client";
import { type GameWithTeams } from "@/db/types";
import { GameCard } from "./game-card";

export function InfoGameCard({ game, isHeader = false }: { game: GameWithTeams; isHeader?: boolean }) {
  return <GameCard game={game} href={isHeader ? undefined : `/games/${game.id}`} />;
}
