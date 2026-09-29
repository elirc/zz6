"use client";

/**
 * What this file does: Renders policy inventory plus authoring and publishing forms for privileged users.
 * What calls it: `src/app/policies/page.tsx`.
 * What it calls: `usePolicies()`, `useCreatePolicy()`, and `usePublishPolicyVersion()`.
 * Junior pitfall: Putting policy publication rules in button handlers instead of trusting the service-layer mutation to enforce them.
 */

import { useState } from "react";

import { usePolicies, useCreatePolicy, usePublishPolicyVersion } from "@/hooks/use-policies";
import type { PolicyListItem } from "@/types/contracts";

function defaultDateOffset(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 16);
}

export function PoliciesScreen() {
  const policies = usePolicies();
  const createPolicy = useCreatePolicy();
  const publishPolicyVersion = usePublishPolicyVersion();
  const [selectedPolicyId, setSelectedPolicyId] = useState<string | null>(null);

  if (policies.isLoading) {
    return <div className="glass-panel rounded-[32px] p-10">Loading policies...</div>;
  }

  if (policies.isError || !policies.data) {
    return (
      <div className="glass-panel rounded-[32px] p-10 text-[var(--danger)]">
        {policies.error instanceof Error ? policies.error.message : "Failed to load policies."}
      </div>
    );
  }

  const { viewer } = policies.data;
  const canAuthor =
    viewer.platformRole === "PLATFORM_ADMIN" ||
    viewer.orgRole === "ORG_OWNER" ||
    viewer.orgRole === "COMPLIANCE_MANAGER";

  return (
    <div className="space-y-8">
      {canAuthor ? (
        <section className="glass-panel rounded-[32px] p-6">
          <p className="eyebrow text-xs text-[var(--muted)]">Create Policy</p>
          <h2 className="mt-2 text-2xl font-semibold">Publish a new policy with version 1</h2>
          <form
            className="mt-6 grid gap-4 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              createPolicy.mutate({
                key: String(formData.get("key")),
                title: String(formData.get("title")),
                category: String(formData.get("category")),
                changeSummary: String(formData.get("changeSummary")),
                bodyMarkdown: String(formData.get("bodyMarkdown")),
                requiredRoles: ["EMPLOYEE", "COMPLIANCE_MANAGER"],
                ackWindowDays: Number(formData.get("ackWindowDays")),
                effectiveAt: new Date(String(formData.get("effectiveAt"))).toISOString(),
              });
              event.currentTarget.reset();
            }}
          >
            <input name="key" placeholder="POLICY-KEY" className="rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-3" />
            <input name="title" placeholder="Policy title" className="rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-3" />
            <input name="category" placeholder="Category" className="rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-3" />
            <input
              name="ackWindowDays"
              type="number"
              defaultValue={7}
              className="rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-3"
            />
            <input
              name="effectiveAt"
              type="datetime-local"
              defaultValue={defaultDateOffset(2)}
              className="rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-3"
            />
            <input
              name="changeSummary"
              placeholder="Change summary"
              className="rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-3 md:col-span-2"
            />
            <textarea
              name="bodyMarkdown"
              rows={5}
              placeholder="Write the policy body"
              className="rounded-3xl border border-[var(--line)] bg-white/80 px-4 py-3 md:col-span-2"
            />
            <button type="submit" className="rounded-full bg-[var(--accent)] px-5 py-3 text-sm font-medium text-white">
              Create policy
            </button>
          </form>
        </section>
      ) : null}

      <section className="grid gap-4">
        {policies.data.policies.map((policy: PolicyListItem) => (
          <article key={policy.policyId} className="glass-panel rounded-[32px] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="eyebrow text-xs text-[var(--muted)]">{policy.key}</p>
                <h3 className="mt-2 text-2xl font-semibold">{policy.title}</h3>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  {policy.category} · Version {policy.currentVersionNumber ?? "Draft"} · Owned by {policy.ownerName}
                </p>
              </div>
              <span className="status-pill" data-tone={policy.pendingExceptions > 0 ? "warning" : "neutral"}>
                {policy.pendingExceptions} pending exceptions
              </span>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {policy.requiredRoles.map((role: string) => (
                <span key={role} className="status-pill" data-tone="neutral">
                  {role}
                </span>
              ))}
            </div>

            {canAuthor ? (
              <div className="mt-6 rounded-3xl bg-white/70 p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">Publish next version</p>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedPolicyId((current) =>
                        current === policy.policyId ? null : policy.policyId,
                      )
                    }
                    className="text-sm text-[var(--accent)]"
                  >
                    {selectedPolicyId === policy.policyId ? "Hide form" : "Show form"}
                  </button>
                </div>

                {selectedPolicyId === policy.policyId ? (
                  <form
                    className="mt-4 grid gap-3 md:grid-cols-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const formData = new FormData(event.currentTarget);
                      publishPolicyVersion.mutate({
                        policyId: policy.policyId,
                        input: {
                          changeSummary: String(formData.get("changeSummary")),
                          bodyMarkdown: String(formData.get("bodyMarkdown")),
                          requiredRoles: ["EMPLOYEE", "COMPLIANCE_MANAGER"],
                          ackWindowDays: Number(formData.get("ackWindowDays")),
                          effectiveAt: new Date(String(formData.get("effectiveAt"))).toISOString(),
                        },
                      });
                      event.currentTarget.reset();
                    }}
                  >
                    <input
                      name="ackWindowDays"
                      type="number"
                      defaultValue={7}
                      className="rounded-2xl border border-[var(--line)] bg-white px-4 py-3"
                    />
                    <input
                      name="effectiveAt"
                      type="datetime-local"
                      defaultValue={defaultDateOffset(3)}
                      className="rounded-2xl border border-[var(--line)] bg-white px-4 py-3"
                    />
                    <input
                      name="changeSummary"
                      placeholder="Change summary"
                      className="rounded-2xl border border-[var(--line)] bg-white px-4 py-3 md:col-span-2"
                    />
                    <textarea
                      name="bodyMarkdown"
                      rows={4}
                      placeholder="Updated policy body"
                      className="rounded-3xl border border-[var(--line)] bg-white px-4 py-3 md:col-span-2"
                    />
                    <button type="submit" className="rounded-full bg-[var(--foreground)] px-5 py-3 text-sm font-medium text-white">
                      Publish next version
                    </button>
                  </form>
                ) : null}
              </div>
            ) : null}
          </article>
        ))}
      </section>
    </div>
  );
}
