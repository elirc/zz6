/**
 * What this file does: Owns exception-request creation, listing, and review state transitions.
 * What calls it: Exception routes, dashboard service, reporting service, and tests.
 * What it calls: Permission checks, acknowledgment repository, exception repository, and audit logging.
 * Junior pitfall: Treating review decisions as a simple field update instead of enforcing "PENDING only" transitions.
 */

import { requirePermission } from "@/lib/auth/permissions";
import { AppError } from "@/lib/errors/app-error";
import { getMockDb } from "@/lib/mock/mock-db";
import {
  findAcknowledgmentById,
  updateAcknowledgment,
} from "@/repositories/acknowledgment-repository";
import { createAuditLog } from "@/repositories/audit-log-repository";
import {
  createExceptionRequest,
  findExceptionByAcknowledgment,
  findExceptionById,
  listExceptionsByRequester,
  listExceptionsByTenant,
  updateExceptionRequest,
} from "@/repositories/exception-repository";
import { listPoliciesByTenant, listPolicyVersionsByTenant } from "@/repositories/policy-repository";
import type { ExceptionView } from "@/types/contracts";
import type { ExceptionStatus, SessionContext } from "@/types/domain";

function toExceptionViews(
  session: SessionContext,
  source = listExceptionsByTenant(session.tenant.id),
): ExceptionView[] {
  const policies = listPoliciesByTenant(session.tenant.id);
  const versions = listPolicyVersionsByTenant(session.tenant.id);
  const db = getMockDb();

  return source
    .map((record) => {
      const policy = policies.find((item) => item.id === record.policyId);
      const version = versions.find((item) => item.id === record.policyVersionId);
      const requester = db.users.find((item) => item.id === record.requesterUserId);

      if (!policy || !version || !requester) {
        return null;
      }

      return {
        exceptionId: record.id,
        policyTitle: policy.title,
        versionNumber: version.versionNumber,
        requesterName: requester.fullName,
        status: record.status,
        reason: record.reason,
        businessJustification: record.businessJustification,
        decisionNote: record.decisionNote,
        requestedAt: record.requestedAt,
        reviewedAt: record.reviewedAt,
      } satisfies ExceptionView;
    })
    .filter((item): item is ExceptionView => item !== null)
    .sort((left, right) => right.requestedAt.localeCompare(left.requestedAt));
}

export function listExceptionsForViewer(session: SessionContext): ExceptionView[] {
  const source =
    session.membership?.role === "EMPLOYEE"
      ? listExceptionsByRequester(session.tenant.id, session.user.id)
      : listExceptionsByTenant(session.tenant.id);

  return toExceptionViews(session, source);
}

export function requestException(
  session: SessionContext,
  input: {
    acknowledgmentId: string;
    reason: string;
    businessJustification: string;
  },
) {
  requirePermission(session, "exception:request:self");

  const acknowledgment = findAcknowledgmentById(session.tenant.id, input.acknowledgmentId);
  if (!acknowledgment) {
    throw new AppError(404, "ACKNOWLEDGMENT_NOT_FOUND", "Acknowledgment not found.");
  }

  if (acknowledgment.userId !== session.user.id) {
    throw new AppError(403, "EXCEPTION_FORBIDDEN", "You can only request exceptions for your own acknowledgments.");
  }

  if (findExceptionByAcknowledgment(session.tenant.id, acknowledgment.id)) {
    throw new AppError(409, "EXCEPTION_EXISTS", "An exception request already exists for this acknowledgment.");
  }

  const record = createExceptionRequest({
    tenantId: session.tenant.id,
    policyId: acknowledgment.policyId,
    policyVersionId: acknowledgment.policyVersionId,
    acknowledgmentId: acknowledgment.id,
    requesterUserId: session.user.id,
    reviewerUserId: null,
    status: "PENDING",
    reason: input.reason,
    businessJustification: input.businessJustification,
    decisionNote: null,
  });

  updateAcknowledgment(session.tenant.id, acknowledgment.id, {
    exceptionId: record.id,
  });

  createAuditLog({
    tenantId: session.tenant.id,
    actorUserId: session.user.id,
    entityType: "EXCEPTION_REQUEST",
    entityId: record.id,
    action: "exception.requested",
    details: { acknowledgmentId: acknowledgment.id },
  });

  return record;
}

export function reviewException(
  session: SessionContext,
  exceptionId: string,
  input: { decision: "APPROVED" | "REJECTED"; decisionNote: string },
) {
  requirePermission(session, "exception:review");

  const record = findExceptionById(session.tenant.id, exceptionId);
  if (!record) {
    throw new AppError(404, "EXCEPTION_NOT_FOUND", "Exception not found.");
  }

  if (record.status !== "PENDING") {
    throw new AppError(
      409,
      "INVALID_EXCEPTION_TRANSITION",
      `Only pending exceptions can be reviewed. Current status: ${record.status}.`,
    );
  }

  const nextStatus: ExceptionStatus =
    input.decision === "APPROVED" ? "APPROVED" : "REJECTED";

  const updated = updateExceptionRequest(session.tenant.id, exceptionId, {
    status: nextStatus,
    reviewerUserId: session.user.id,
    decisionNote: input.decisionNote,
    reviewedAt: new Date().toISOString(),
  });

  const acknowledgment = findAcknowledgmentById(session.tenant.id, record.acknowledgmentId);
  if (!acknowledgment) {
    throw new AppError(500, "ACKNOWLEDGMENT_MISSING", "Linked acknowledgment disappeared.");
  }

  if (nextStatus === "APPROVED") {
    updateAcknowledgment(session.tenant.id, acknowledgment.id, {
      status: "EXEMPTED",
    });
  }

  createAuditLog({
    tenantId: session.tenant.id,
    actorUserId: session.user.id,
    entityType: "EXCEPTION_REQUEST",
    entityId: updated.id,
    action: `exception.${nextStatus.toLowerCase()}`,
    details: { acknowledgmentId: acknowledgment.id, decisionNote: input.decisionNote },
  });

  // ⚠️ SENIOR NOTE: This is the state machine boundary. If `record.status !== "PENDING"` is removed, reviewers can silently double-approve or reverse history.
  return updated;
}

export function countPendingExceptions(tenantId: string): number {
  return listExceptionsByTenant(tenantId).filter((record) => record.status === "PENDING").length;
}
