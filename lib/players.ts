// Player names: every name that enters is normalized, every comparison uses
// the key. The DB's unique index on lower(btrim(name)) enforces the same rule.

export function normalizePlayerName(name: string): string {
  return name.trim();
}

export function playerNameKey(name: string): string {
  return normalizePlayerName(name).toLowerCase();
}
