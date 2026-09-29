"use client";

/**
 * What this file does: Renders the overview dashboard from a single aggregated API payload.
 * What calls it: `src/app/page.tsx`.
 * What it calls: `useDashboard()` and `useAcknowledgePolicy()`.
 * Junior pitfall: Reconstructing business status from raw IDs inside the JSX instead of consuming the view model returned by the service layer.
 */

import { useAcknowledgePolicy } from "@/hooks/use-acknowledgments";
import { useDashboard } from "@/hooks/use-dashboard";
import type { AcknowledgmentView, DashboardResponse, PolicyListItem } from "@/types/contracts";

function toneForStatus(status: string | null) {
  if (status === "ACKNOWLEDGED" || status === "EXEMPTED") return "success";
  if (status === "OVERDUE") return "danger";
  if (status === "PENDING") return "warning";
  return "neutral";
}

export function DashboardScreen() {
  const dashboard = useDashboard();
  const acknowledgeMutation = useAcknowledgePolicy();

  if (dashboard.isLoading) {
    return <div className="glass-panel rounded-[32px] p-10">Loading dashboard...</div>;
  }

  if (dashboard.isError || !dashboard.data) {
    return (
      <div className="glass-panel rounded-[32px] p-10 text-[var(--danger)]">
        {dashboard.error instanceof Error ? dashboard.error.message : "Failed to load dashboard."}
      </div>
    );
  }

  const { summary, recentPolicies, myAcknowledgments, recentAuditLogs, viewer } = dashboard.data;

  return (
    <div className="space-y-8">
      <section className="glass-panel rounded-[32px] p-8">
        <p className="eyebrow text-xs text-[var(--muted)]">First Action</p>
        <h2 className="mt-3 text-4xl font-semibold tracking-tight">
          Realistic compliance portal focused on tenant-aware backend boundaries.
        </h2>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-[var(--muted)]">
          Major decisions: multi-tenancy, explicit RBAC, service and repository separation,
          policy version history, and exception review as a state machine. The stack uses
          Next.js, TypeScript, Tailwind, Zod, React Query, and a Prisma/PostgreSQL schema,
          with an in-memory repository implementation so the learning flow stays zero-setup.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Visible Policies", value: summary.totalPolicies },
          { label: "Due Acknowledgments", value: summary.dueAcknowledgments },
          { label: "Overdue Acknowledgments", value: summary.overdueAcknowledgments },
          { label: "Pending Exceptions", value: summary.pendingExceptions },
        ].map((item) => (
          <article key={item.label} className="glass-panel rounded-[28px] p-6">
            <p className="text-sm text-[var(--muted)]">{item.label}</p>
            <p className="mt-4 text-4xl font-semibold">{item.value}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <article className="glass-panel rounded-[32px] p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow text-xs text-[var(--muted)]">Policies</p>
              <h3 className="mt-2 text-2xl font-semibold">Recently active policies</h3>
            </div>
            <p className="text-sm text-[var(--muted)]">{viewer.tenantName}</p>
          </div>

          <div className="mt-6 space-y-3">
            {recentPolicies.map((policy: PolicyListItem) => (
              <div key={policy.policyId} className="rounded-3xl bg-white/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold">{policy.title}</p>
                    <p className="text-sm text-[var(--muted)]">
                      {policy.key} · {policy.category} · Owner {policy.ownerName}
                    </p>
                  </div>
                  <span className="status-pill" data-tone={toneForStatus(policy.employeeStatus)}>
                    {policy.employeeStatus ?? policy.currentVersionStatus ?? "Visible"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel rounded-[32px] p-6">
          <p className="eyebrow text-xs text-[var(--muted)]">Your Queue</p>
          <h3 className="mt-2 text-2xl font-semibold">Acknowledgments</h3>

          <div className="mt-6 space-y-3">
            {myAcknowledgments.map((acknowledgment: AcknowledgmentView) => (
              <div key={acknowledgment.acknowledgmentId} className="rounded-3xl bg-white/70 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{acknowledgment.policyTitle}</p>
                    <p className="text-sm text-[var(--muted)]">
                      Version {acknowledgment.versionNumber} · Due {new Date(acknowledgment.dueAt).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="status-pill" data-tone={toneForStatus(acknowledgment.status)}>
                    {acknowledgment.status}
                  </span>
                </div>

                {viewer.orgRole === "EMPLOYEE" && acknowledgment.status !== "ACKNOWLEDGED" && acknowledgment.status !== "EXEMPTED" ? (
                  <button
                    type="button"
                    onClick={() =>
                      acknowledgeMutation.mutate({
                        acknowledgmentId: acknowledgment.acknowledgmentId,
                        note: "Completed from dashboard",
                      })
                    }
                    className="mt-4 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white"
                  >
                    Mark acknowledged
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="glass-panel rounded-[32px] p-6">
        <p className="eyebrow text-xs text-[var(--muted)]">Audit Trail</p>
        <h3 className="mt-2 text-2xl font-semibold">Recent audit events</h3>

        <div className="mt-6 grid gap-3">
          {recentAuditLogs.map((log: DashboardResponse["recentAuditLogs"][number]) => (
            <div key={log.id} className="rounded-3xl bg-white/70 p-4">
              <p className="font-semibold">{log.action}</p>
              <p className="text-sm text-[var(--muted)]">
                {log.actorName} · {log.entityType} · {log.entityId}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
