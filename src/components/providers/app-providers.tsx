"use client";

/**
 * What this file does: Creates the React Query client and exposes it to the app tree.
 * What calls it: `src/app/layout.tsx`.
 * What it calls: `QueryClientProvider` from React Query.
 * Junior pitfall: Recreating the query client on every render and accidentally wiping cached data after each state update.
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  // ⚠️ SENIOR NOTE: The lazy `useState` initializer keeps one stable QueryClient instance for the browser session.
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
