import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

import { type Standing } from "@/lib/types"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Get the year from ten months ago
export function getBowlYear() {
  const now = new Date();
  let year = now.getFullYear();
  if (now.getMonth() < 10) {
    year -= 1;
  }
  return year;
}

export function parseDate(dateString: string): Date {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid date string: ${dateString}`);
  }
  return date;
}

export function isLastPlace(standing: Standing, standings: Standing[]): boolean {
  const lowestPoints = Math.min(...standings.map(s => s.points))
  return standing.points === lowestPoints;
}

export function isFirstPlace(standing: Standing, standings: Standing[]): boolean {
  const highestPoints = Math.max(...standings.map(s => s.points))
  return standing.points === highestPoints;
}

// A crown or last-place marker means nothing while everyone is tied.
export function hasSpread(standings: Standing[]): boolean {
  return standings.some((s) => s.points !== standings[0].points);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Checked before an id reaches SQL, so a malformed one is never a 22P02 error.
export function isUuid(value: string): boolean {
  return UUID.test(value);
}
