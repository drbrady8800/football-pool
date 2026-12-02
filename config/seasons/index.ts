import type { SeasonConfig } from "@/lib/cfp";
import { season2024 } from "./2024";
import { season2025 } from "./2025";
import { season2026 } from "./2026";

export const seasonConfigs: SeasonConfig[] = [season2024, season2025, season2026];

export function getSeasonConfig(season: number): SeasonConfig | null {
  return seasonConfigs.find((c) => c.season === season) ?? null;
}
