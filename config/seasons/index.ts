import type { SeasonConfig } from "@/lib/cfp";
import { season2024 } from "./2024";
import { season2025 } from "./2025";
import { season2026 } from "./2026";
import { LIVE_MOCK_SEASON, isMockSeason, liveMockSeasonConfig, mockSeasonConfig, mockSeasonLabel } from "./mock";

export const seasonConfigs: SeasonConfig[] = [season2024, season2025, season2026];

export function getSeasonConfig(season: number): SeasonConfig | null {
  if (season === LIVE_MOCK_SEASON) return liveMockSeasonConfig;
  if (isMockSeason(season)) return mockSeasonConfig;
  return seasonConfigs.find((c) => c.season === season) ?? null;
}

export function seasonLabel(season: number): string {
  return isMockSeason(season) ? mockSeasonLabel(season) : String(season);
}

// Routes answer this with 400 and its message (games sync and picks upload).
export class NoSeasonConfigError extends Error {
  constructor(season: number) {
    super(`No config for season ${season}. Add config/seasons/${season}.ts.`);
    this.name = "NoSeasonConfigError";
  }
}

export function requireSeasonConfig(season: number): SeasonConfig {
  const config = getSeasonConfig(season);
  if (!config) throw new NoSeasonConfigError(season);
  return config;
}
