"use client";

/**
 * What this file does: Renders the audit-ready report view and exposes a simple overdue-only filter.
 * What calls it: `src/app/reports/page.tsx`.
 * What it calls: `useComplianceReport()`.
 * Junior pitfall: Treating reports as passive tables even though they encode important business definitions like completion rate.
 */

import { useState } from "react";

import { useComplianceReport } from "@/hooks/use-compliance-report";
import type { AcknowledgmentView, ComplianceReportResponse } from "@/types/contracts";

export function ReportsScreen() {
  const [includeOverdueOnly, setIncludeOverdueOnly] = useState(false);
  const report = useComplianceReport(includeOverdueOnly);

  if (report.isLoading) {
    return <div className="glass-panel rounded-[32px] p-10">Loading report...</div>;
  }

  if (report.isError || !report.data) {
    return (
      <div className="glass-panel rounded-[32px] p-10 text-[var(--danger)]">
        {report.error instanceof Error ? report.error.message : "Failed to load report."}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="glass-panel rounded-[32px] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="eyebrow text-xs text-[var(--muted)]">Compliance Report</p>
            <h2 className="mt-2 text-3xl font-semibold">Operational posture for {report.data.viewer.tenantName}</h2>
          </div>
          <label className="flex items-center gap-3 rounded-full bg-white/75 px-4 py-3 text-sm">
            <input
              type="checkbox"
              checked={includeOverdueOnly}
              onChange={(event) => setIncludeOverdueOnly(event.target.checked)}
            />
            Show overdue work only
          </label>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[
            { label: "Policies", value: report.data.overview.totalPolicies },
            { label: "Published Versions", value: report.data.overview.publishedPolicies },
            { label: "Completion Rate", value: `${report.data.overview.acknowledgmentCompletionRate}%` },
            { label: "Overdue Acks", value: report.data.overview.overdueAcknowledgments },
            { label: "Pending Exceptions", value: report.data.overview.pendingExceptions },
            { label: "Approved Exceptions", value: report.data.overview.approvedExceptions },
          ].map((item) => (
            <article key={item.label} className="rounded-3xl bg-white/70 p-5">
              <p className="text-sm text-[var(--muted)]">{item.label}</p>
              <p className="mt-3 text-3xl font-semibold">{item.value}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <article className="glass-panel rounded-[32px] p-6">
          <p className="eyebrow text-xs text-[var(--muted)]">By Policy</p>
          <h3 className="mt-2 text-2xl font-semibold">Completion by published version</h3>
          <div className="mt-6 space-y-3">
            {report.data.byPolicy.map((policy: ComplianceReportResponse["byPolicy"][number]) => (
              <div key={policy.policyId} className="rounded-3xl bg-white/70 p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{policy.title}</p>
                  <span className="status-pill" data-tone={policy.overdueCount > 0 ? "warning" : "success"}>
                    v{policy.versionNumber}
                  </span>
                </div>
                <p className="mt-3 text-sm text-[var(--muted)]">
                  Assigned {policy.assignedCount} · Acknowledged {policy.acknowledgedCount} · Overdue {policy.overdueCount} · Exempted {policy.exemptedCount}
                </p>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel rounded-[32px] p-6">
          <p className="eyebrow text-xs text-[var(--muted)]">Escalations</p>
          <h3 className="mt-2 text-2xl font-semibold">Overdue acknowledgments</h3>
          <div className="mt-6 space-y-3">
            {report.data.overdueAcknowledgments.map((acknowledgment: AcknowledgmentView) => (
              <div key={acknowledgment.acknowledgmentId} className="rounded-3xl bg-white/70 p-4">
                <p className="font-semibold">{acknowledgment.policyTitle}</p>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Version {acknowledgment.versionNumber} · Due {new Date(acknowledgment.dueAt).toLocaleDateString()}
                </p>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
