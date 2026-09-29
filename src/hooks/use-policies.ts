"use client";

/**
 * What this file does: Exposes policy queries and mutations to the UI while centralizing cache invalidation.
 * What calls it: `src/components/policies/policies-screen.tsx`.
 * What it calls: React Query plus the policies REST endpoints.
 * Junior pitfall: Invalidating only the list you can see and forgetting dashboards/reports that also depend on the same write.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchJson } from "@/hooks/api-client";
import type { PoliciesResponse } from "@/types/contracts";
import type { CreatePolicyInput, PublishPolicyVersionInput } from "@/services/policy-service";

export function usePolicies() {
  return useQuery({
    queryKey: ["policies"],
    queryFn: () => fetchJson<PoliciesResponse>("/api/policies"),
  });
}

export function useCreatePolicy() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreatePolicyInput) =>
      fetchJson("/api/policies", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["policies"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["compliance-report"] }),
      ]);
    },
  });
}

export function usePublishPolicyVersion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      policyId,
      input,
    }: {
      policyId: string;
      input: PublishPolicyVersionInput;
    }) =>
      fetchJson(`/api/policies/${policyId}/versions`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["policies"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["exceptions"] }),
        queryClient.invalidateQueries({ queryKey: ["compliance-report"] }),
      ]);
    },
  });
}
