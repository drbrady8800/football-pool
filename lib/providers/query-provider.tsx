"use client";

import { useAuth } from '@clerk/nextjs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { ApiError } from '@/lib/api/client';

// A 4xx will answer the same way again; anything else gets one more try.
const isClientError = (error: unknown) => error instanceof ApiError && error.status >= 400 && error.status < 500;

// When the signed-in account changes (sign out, or someone else signs in on a
// shared device), drop every cached answer. The first load is not a change.
function ClearOnAccountChange({ queryClient }: { queryClient: QueryClient }) {
  const { isLoaded, userId } = useAuth();
  const previous = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!isLoaded) return;
    const current = userId ?? null;
    if (previous.current !== undefined && previous.current !== current) queryClient.clear();
    previous.current = current;
  }, [isLoaded, userId, queryClient]);

  return null;
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // With SSR, we usually want to set some default staleTime
            // above 0 to avoid refetching immediately on the client
            staleTime: 5 * 60 * 1000, // 5 minutes
            gcTime: 5 * 60 * 1000, // 5 minutes
            refetchOnWindowFocus: false,
            retry: (failureCount, error) => !isClientError(error) && failureCount < 1
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ClearOnAccountChange queryClient={queryClient} />
      {children}
    </QueryClientProvider>
  );
}
