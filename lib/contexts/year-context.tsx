"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useSearchParams, usePathname, useRouter } from 'next/navigation';
import { FIRST_YEAR, parseYear, resolveYear, withYear, YEAR_STORAGE_KEY } from '@/lib/year';

export { YEAR_STORAGE_KEY };

interface YearContextType {
  year: number;
  currentYear: number;
  // Current season down to 2024, then any extra seasons (the local Test season).
  seasons: number[];
  setYear: (year: number) => void;
}

const YearContext = createContext<YearContextType | undefined>(undefined);

// sessionStorage can throw (blocked storage); the URL alone still works then.
function readStored(): string | null {
  try {
    return window.sessionStorage.getItem(YEAR_STORAGE_KEY);
  } catch {
    return null;
  }
}
function writeStored(year: number) {
  try {
    window.sessionStorage.setItem(YEAR_STORAGE_KEY, String(year));
  } catch {
    // ignore
  }
}

export function YearProvider({
  currentYear,
  extraSeasons,
  children
}: {
  currentYear: number;
  extraSeasons: readonly number[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlRaw = searchParams.get('year');
  const query = searchParams.toString();

  // First render (server and client) uses only the URL; storage is read in the effect below.
  const [year, setYearState] = useState<number>(parseYear(urlRaw, currentYear, extraSeasons) ?? currentYear);

  // The URL year wins and is remembered; without a valid one, the remembered year is put
  // back into the URL (replace, so Back does not return to the bare address).
  useEffect(() => {
    const resolved = resolveYear(urlRaw, readStored(), currentYear, extraSeasons);
    setYearState(resolved.year);
    if (parseYear(urlRaw, currentYear, extraSeasons) !== null) writeStored(resolved.year);
    if (resolved.fixUrl) {
      const here = `${pathname}${query ? `?${query}` : ''}${window.location.hash}`;
      router.replace(withYear(here, resolved.year), { scroll: false });
    }
  }, [urlRaw, query, pathname, currentYear, extraSeasons, router]);

  const seasons = [
    ...Array.from({ length: Math.max(currentYear - FIRST_YEAR + 1, 0) }, (_, i) => currentYear - i),
    ...extraSeasons
  ];

  const setYear = (newYear: number) => {
    writeStored(newYear);
    setYearState(newYear);
    router.push(withYear(`${pathname}${query ? `?${query}` : ''}`, newYear), { scroll: false });
  };

  return (
    <YearContext.Provider value={{ year, currentYear, seasons, setYear }}>
      {children}
    </YearContext.Provider>
  );
}

export function useYear() {
  const context = useContext(YearContext);
  if (context === undefined) {
    throw new Error('useYear must be used within a YearProvider');
  }
  return context;
}

// Adds the selected year to an internal href; anything else is returned unchanged.
export function useYearHref(): (href: string) => string {
  const { year } = useYear();
  return useCallback((href: string) => withYear(href, year), [year]);
}
