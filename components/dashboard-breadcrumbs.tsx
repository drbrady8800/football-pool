"use client";
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Skeleton } from '@/components/ui/skeleton';
import { useYear, useYearHref } from '@/lib/contexts/year-context';
import { useGameById } from '@/lib/api/hooks/use-games';
import { useUserById } from '@/lib/api/hooks/use-users';

// Same names as the nav and the page headings.
const ROUTE_NAMES: Record<string, string> = { predictions: 'What if', analysis: 'Picks analysis', picks: 'My picks' };
const capitalize = (s: string) => ROUTE_NAMES[s] ?? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

function GameBreadcrumb({ gameId }: { gameId: string }) {
  const { year } = useYear();
  const { data: game, isLoading } = useGameById(gameId, year);

  if (isLoading) {
    return <Skeleton className="h-4 w-20" />;
  }

  return <span className="block max-w-48 truncate">{game?.name || gameId}</span>;
}

function UserBreadcrumb({ userId }: { userId: string }) {
  const { data: user, isLoading } = useUserById(userId);

  if (isLoading) {
    return <Skeleton className="h-4 w-20" />;
  }

  return <span className="block max-w-48 truncate">{user?.name || userId}</span>;
}

export default function DashboardBreadcrumbs() {
  const pathname = usePathname();
  const yearHref = useYearHref();
  const splitPathname = pathname.split("/");
  const linkRoutes = splitPathname.slice(1, -1);
  const finalRoute = splitPathname.slice(-1);

  // Function to check if a route is a game UUID
  const isGameRoute = (routePath: string) => {
    return routePath.match(/\/games\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  };

  // Function to check if a route is a game UUID
  const isUserRoute = (routePath: string) => {
    return routePath.match(/\/leaderboard\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  };

  return (
    <Breadcrumb className="hidden md:flex">
      <BreadcrumbList>
        <BreadcrumbItem key="home">
          <BreadcrumbLink asChild>
            <Link href={yearHref("/")}>Home</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        {linkRoutes.map((route, index) => {
          if (route === '') return null;
          const routePath = `/${linkRoutes.slice(0, index + 1).join('/')}`;
          return (
            <React.Fragment key={routePath}>
              <BreadcrumbSeparator key={`${routePath}-separator`} />
              <BreadcrumbItem key={routePath}>
                <BreadcrumbLink asChild>
                  <Link href={yearHref(routePath)}>
                    {isGameRoute(routePath) ? (
                      <GameBreadcrumb gameId={route} />
                    ) : isUserRoute(routePath) ? (
                      <UserBreadcrumb userId={route} />
                    ) : (
                      capitalize(route)
                    )}
                  </Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
            </React.Fragment>
          );
        })}
        {finalRoute.length > 0 && finalRoute[0] && (
          <React.Fragment key="final-route">
            <BreadcrumbSeparator />
            <BreadcrumbItem key="current-page">
              <BreadcrumbPage>
                {isGameRoute(pathname) ? (
                  <GameBreadcrumb gameId={finalRoute[0]} />
                ) : isUserRoute(pathname) ? (
                  <UserBreadcrumb userId={finalRoute[0]} />
                ) : (
                  capitalize(finalRoute[0])
                )}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </React.Fragment>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
