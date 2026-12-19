"use client";

import { Suspense } from 'react';
import { seasonLabel } from '@/config/seasons';
import { useYear } from '@/lib/contexts/year-context';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

function YearSelectorInner() {
  const { year, setYear, seasons, currentYear } = useYear();

  const handleYearChange = (yearString: string) => {
    const newYear = parseInt(yearString, 10);
    if (!isNaN(newYear)) {
      setYear(newYear);
    }
  };

  return (
    <Select
      value={year.toString()}
      onValueChange={handleYearChange}
    >
      <SelectTrigger className="h-11 w-auto shrink-0 justify-start gap-2 px-3 py-0 text-sm sm:px-4 [&>span]:line-clamp-none [&>span]:whitespace-nowrap [&>svg]:ml-1 [&>svg]:shrink-0">
        <span className="text-muted-foreground max-sm:sr-only">Season</span>
        <SelectValue placeholder={seasonLabel(currentYear)} />
      </SelectTrigger>
      <SelectContent>
        {seasons.map((y) => (
          <SelectItem key={y} value={y.toString()}>
            {seasonLabel(y)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function YearSelector() {
  return (
    <Suspense fallback={<div className="h-11 w-28" />}>
      <YearSelectorInner />
    </Suspense>
  );
}
