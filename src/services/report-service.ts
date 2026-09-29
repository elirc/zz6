/**
 * What this file does: Builds audit-ready reporting views out of policy, acknowledgment, and exception data.
 * What calls it: Report routes and dashboard service.
 * What it calls: Permission checks plus repository-layer reads.
 * Junior pitfall: Computing reports directly in React components and scattering business definitions of "completion" across the UI.
 */

import { requirePermission } from "@/lib/auth/permissions";
import { listAcknowledgmentsByTenant } from "@/repositories/acknowledgment-repository";
import { listExceptionsByTenant } from "@/repositories/exception-repository";
import { listPoliciesByTenant, listPolicyVersionsByTenant } from "@/repositories/policy-repository";
import { listAcknowledgmentsForViewer } from "@/services/acknowledgment-service";
import { listExceptionsForViewer } from "@/services/exception-service";
import { listPoliciesForViewer } from "@/services/policy-service";
import { toViewerSummary } from "@/services/session-service";
import type { ComplianceReportResponse, PolicyListItem } from "@/types/contracts";
import type { SessionContext } from "@/types/domain";

export function getComplianceReport(
  session: SessionContext,
  options?: { includeOverdueOnly?: boolean },
): ComplianceReportResponse {
  requirePermission(session, "report:read");

  const policies = listPoliciesByTenant(session.tenant.id);
  const versions = listPolicyVersionsByTenant(session.tenant.id);
  const acknowledgments = listAcknowledgmentsByTenant(session.tenant.id);
  const exceptions = listExceptionsByTenant(session.tenant.id);
  const visiblePolicyViews = listPoliciesForViewer(session);
  const allVisibleAcknowledgments = listAcknowledgmentsForViewer(session);
  const overdueAcknowledgments = allVisibleAcknowledgments.filter(
    (item) => item.status === "OVERDUE",
  );
  const pendingExceptions = listExceptionsForViewer(session).filter(
    (item) => item.status === "PENDING",
  );

  const byPolicy = visiblePolicyViews
    .filter((policy): policy is PolicyListItem & { currentVersionId: string } => Boolean(policy.currentVersionId))
    .map((policy) => {
      const version = versions.find((item) => item.id === policy.currentVersionId);
      const matchingAcknowledgments = acknowledgments.filter(
        (acknowledgment) => acknowledgment.policyVersionId === policy.currentVersionId,
      );

      return {
        policyId: policy.policyId,
        title: policy.title,
        versionNumber: version?.versionNumber ?? 0,
        assignedCount: matchingAcknowledgments.length,
        acknowledgedCount: matchingAcknowledgments.filter((item) => item.status === "ACKNOWLEDGED").length,
        overdueCount: matchingAcknowledgments.filter((item) => item.status === "OVERDUE").length,
        exemptedCount: matchingAcknowledgments.filter((item) => item.status === "EXEMPTED").length,
      };
    });

  const filteredOverdueAcknowledgments =
    options?.includeOverdueOnly ? overdueAcknowledgments : allVisibleAcknowledgments;

  const completionDenominator = acknowledgments.length || 1;
  const completionNumerator = acknowledgments.filter(
    (item) => item.status === "ACKNOWLEDGED" || item.status === "EXEMPTED",
  ).length;

  // ⚠️ SENIOR NOTE: Reports become security-sensitive very quickly. They must be assembled from tenant-scoped repository reads, not ad hoc global arrays.
  return {
    viewer: toViewerSummary(session),
    profiles: [],
    generatedAt: new Date().toISOString(),
    overview: {
      totalPolicies: policies.length,
      publishedPolicies: versions.filter((item) => item.status === "PUBLISHED").length,
      acknowledgmentCompletionRate: Number(
        ((completionNumerator / completionDenominator) * 100).toFixed(1),
      ),
      overdueAcknowledgments: overdueAcknowledgments.length,
      approvedExceptions: exceptions.filter((item) => item.status === "APPROVED").length,
      pendingExceptions: pendingExceptions.length,
    },
    byPolicy,
    overdueAcknowledgments: filteredOverdueAcknowledgments,
    pendingExceptions,
  };
}
