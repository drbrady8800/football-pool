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
      <SelectTrigger aria-label="Season" className="h-11 gap-2 sm:h-10">
        <span aria-hidden="true" className="text-muted-foreground">Season</span>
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
    <Suspense fallback={<div className="h-11 w-28 sm:h-10" />}>
      <YearSelectorInner />
    </Suspense>
  );
}
