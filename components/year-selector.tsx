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
      <SelectTrigger className="w-[140px]">
        <SelectValue placeholder={currentYear.toString()} />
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
    <Suspense fallback={<div className="w-[140px] h-10" />}>
      <YearSelectorInner />
    </Suspense>
  );
}
