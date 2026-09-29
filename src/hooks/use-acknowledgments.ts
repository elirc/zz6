"use client";

/**
 * What this file does: Exposes acknowledgment mutations and keeps affected screens in sync after completion.
 * What calls it: Dashboard and policy UI where employees complete assigned acknowledgments.
 * What it calls: React Query plus the acknowledgment REST endpoint.
 * Junior pitfall: Mutating acknowledgment state without invalidating exceptions and reports that derive from the same records.
 */

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { fetchJson } from "@/hooks/api-client";

export function useAcknowledgePolicy() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ acknowledgmentId, note }: { acknowledgmentId: string; note?: string }) =>
      fetchJson(`/api/acknowledgments/${acknowledgmentId}`, {
        method: "POST",
        body: JSON.stringify({ note }),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["policies"] }),
        queryClient.invalidateQueries({ queryKey: ["exceptions"] }),
        queryClient.invalidateQueries({ queryKey: ["compliance-report"] }),
      ]);
    },
  });
}
