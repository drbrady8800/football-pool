"use client"
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function GameCardSkeleton({ isHeader }: { isHeader?: boolean }) {
  return (
    <Card 
      className={`w-full mb-4 relative ${!isHeader ? "max-w-2xl" : ""}`}
    >
      <div className="relative flex flex-col md:grid md:grid-cols-12 items-center p-6">        
        <div className="w-full grid grid-cols-2 md:col-span-12 md:grid-cols-12 items-center">
          {/* Home Team */}
          <div className="col-span-1 md:col-span-4 flex flex-col md:flex-row md:items-center gap-4 z-10">
            <Skeleton className="w-16 h-16 rounded-full" />
            <div className="min-w-0 space-y-2">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-4 w-24" />
            </div>
          </div>

          {/* Game Info - Desktop */}
          <div className="hidden md:block md:col-span-4">
            <div className="flex flex-col items-center justify-center">
              <Skeleton className="h-4 w-24 mb-2" />
              <Skeleton className="h-8 w-16" />
            </div>
          </div>

          {/* Away Team */}
          <div className="col-span-1 md:col-span-4 flex flex-col-reverse md:flex-row items-end md:items-center justify-end gap-4 z-10">
            <div className="text-right min-w-0 space-y-2">
              <Skeleton className="h-6 w-32 ml-auto" />
              <Skeleton className="h-4 w-24 ml-auto" />
            </div>
            <Skeleton className="w-16 h-16 rounded-full" />
          </div>
        </div>

        {/* Game Name Row Desktop */}
        <div className="w-full md:col-span-12 mt-4 hidden md:block">
          <Skeleton className="h-4 w-96 mx-auto" />
        </div>

        {/* Game Info - Mobile */}
        <div className="w-full mt-4 md:hidden">
          <div className="flex flex-col items-center justify-center">
            <Skeleton className="h-4 w-24 mb-2" />
            <Skeleton className="h-8 w-16" />
          </div>
        </div>

        {/* Game Name Row Mobile */}
        <div className="w-full md:col-span-12 mt-4 md:hidden block">
          <Skeleton className="h-4 w-48 mx-auto" />
        </div>
      </div>
    </Card>
  );
}
