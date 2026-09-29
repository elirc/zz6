"use client";

/**
 * What this file does: Fetches the aggregated dashboard payload for the overview page.
 * What calls it: `src/components/dashboard/dashboard-screen.tsx`.
 * What it calls: React Query and the dashboard REST endpoint.
 * Junior pitfall: Splitting one coherent dashboard payload into too many queries and creating unnecessary loading complexity.
 */

import { useQuery } from "@tanstack/react-query";

import { fetchJson } from "@/hooks/api-client";
import type { DashboardResponse } from "@/types/contracts";

export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: () => fetchJson<DashboardResponse>("/api/dashboard"),
  });
}
