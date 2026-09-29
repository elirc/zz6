"use client";

/**
 * What this file does: Exposes exception list/create/review hooks and centralizes related cache invalidation.
 * What calls it: `src/components/exceptions/exceptions-screen.tsx`.
 * What it calls: React Query and the exception REST endpoints.
 * Junior pitfall: Forgetting that approving an exception also changes acknowledgment/reporting state, not just the exception list.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchJson } from "@/hooks/api-client";
import type { ExceptionsResponse } from "@/types/contracts";

export function useExceptions() {
  return useQuery({
    queryKey: ["exceptions"],
    queryFn: () => fetchJson<ExceptionsResponse>("/api/exceptions"),
  });
}

export function useRequestException() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      acknowledgmentId: string;
      reason: string;
      businessJustification: string;
    }) =>
      fetchJson("/api/exceptions", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["exceptions"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["policies"] }),
        queryClient.invalidateQueries({ queryKey: ["compliance-report"] }),
      ]);
    },
  });
}

export function useReviewException() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      exceptionId,
      decision,
      decisionNote,
    }: {
      exceptionId: string;
      decision: "APPROVED" | "REJECTED";
      decisionNote: string;
    }) =>
      fetchJson(`/api/exceptions/${exceptionId}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, decisionNote }),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["exceptions"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["policies"] }),
        queryClient.invalidateQueries({ queryKey: ["compliance-report"] }),
      ]);
    },
  });
}
