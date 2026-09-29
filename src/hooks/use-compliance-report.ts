"use client";

/**
 * What this file does: Fetches the compliance report payload, optionally filtered to overdue work only.
 * What calls it: `src/components/reports/reports-screen.tsx`.
 * What it calls: React Query and the report REST endpoint.
 * Junior pitfall: Encoding filter state in component-local effects instead of the query key, which breaks cache correctness.
 */

import { useQuery } from "@tanstack/react-query";

import { fetchJson } from "@/hooks/api-client";
import type { ComplianceReportResponse } from "@/types/contracts";

export function useComplianceReport(includeOverdueOnly: boolean) {
  const query = includeOverdueOnly ? "?includeOverdueOnly=true" : "";

  return useQuery({
    queryKey: ["compliance-report", includeOverdueOnly],
    queryFn: () =>
      fetchJson<ComplianceReportResponse>(`/api/reports/compliance${query}`),
  });
}
