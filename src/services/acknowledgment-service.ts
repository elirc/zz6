import { withMockTransaction } from "@/lib/mock/mock-db";
import { acknowledgePolicySchema } from "@/lib/validation/acknowledgment-schemas";
/**
 * What this file does: Owns acknowledgment read models and the self-service acknowledgment mutation.
 * What calls it: Dashboard routes, acknowledgment routes, and reporting services.
 * What it calls: Permission checks, acknowledgment repository, policy repository, and audit logs.
 * Junior pitfall: Letting any authenticated user acknowledge any record instead of checking ownership against the current session.
 */

import { requirePermission } from "@/lib/auth/permissions";
import { AppError } from "@/lib/errors/app-error";
import {
  findAcknowledgmentById,
  listAcknowledgmentsByTenant,
  listAcknowledgmentsByUser,
  updateAcknowledgment,
} from "@/repositories/acknowledgment-repository";
import { createAuditLog } from "@/repositories/audit-log-repository";
import { listPoliciesByTenant, listPolicyVersionsByTenant } from "@/repositories/policy-repository";
import type { AcknowledgmentView } from "@/types/contracts";
import type { SessionContext } from "@/types/domain";

export function listAcknowledgmentsForViewer(session: SessionContext): AcknowledgmentView[] {
  requirePermission(session, session.membership?.role === "EMPLOYEE" ? "acknowledgment:read:self" : "acknowledgment:read:tenant");
  const source =
    session.membership?.role === "EMPLOYEE"
      ? listAcknowledgmentsByUser(session.tenant.id, session.user.id)
      : listAcknowledgmentsByTenant(session.tenant.id);

  const policies = listPoliciesByTenant(session.tenant.id);
  const versions = listPolicyVersionsByTenant(session.tenant.id);

  return source
    .map((acknowledgment) => {
      const policy = policies.find((item) => item.id === acknowledgment.policyId);
      const version = versions.find((item) => item.id === acknowledgment.policyVersionId);

      if (!policy || !version) {
        return null;
      }

      return {
        acknowledgmentId: acknowledgment.id,
        policyTitle: policy.title,
        versionNumber: version.versionNumber,
        status: acknowledgment.status,
        dueAt: acknowledgment.dueAt,
        acknowledgedAt: acknowledgment.acknowledgedAt,
        exceptionId: acknowledgment.exceptionId,
      } satisfies AcknowledgmentView;
    })
    .filter((item): item is AcknowledgmentView => item !== null)
    .sort((left, right) => left.dueAt.localeCompare(right.dueAt));
}

export function acknowledgePolicy(
  session: SessionContext,
  acknowledgmentId: string,
  note?: string,
) {
  requirePermission(session, "acknowledgment:acknowledge:self");
  note = acknowledgePolicySchema.parse({ note }).note;
  return withMockTransaction(() => {


  const acknowledgment = findAcknowledgmentById(session.tenant.id, acknowledgmentId);
  if (!acknowledgment) {
    throw new AppError(404, "ACKNOWLEDGMENT_NOT_FOUND", "Acknowledgment not found.");
  }

  if (acknowledgment.userId !== session.user.id) {
    throw new AppError(403, "ACKNOWLEDGMENT_FORBIDDEN", "You can only acknowledge your own record.");
  }

  if (acknowledgment.status === "EXEMPTED") {
    throw new AppError(409, "ACKNOWLEDGMENT_EXEMPTED", "Exempted policies do not require acknowledgment.");
  }

  if (acknowledgment.status === "ACKNOWLEDGED") return acknowledgment;

  const updated = updateAcknowledgment(session.tenant.id, acknowledgmentId, {
    status: "ACKNOWLEDGED",
    acknowledgedAt: new Date().toISOString(),
  });

  createAuditLog({
    tenantId: session.tenant.id,
    actorUserId: session.user.id,
    entityType: "ACKNOWLEDGMENT",
    entityId: updated.id,
    action: "acknowledgment.completed",
    details: { note: note ?? null, status: updated.status },
  });

  // ⚠️ SENIOR NOTE: This mutation is self-scoped by `acknowledgment.userId === session.user.id`; missing that check becomes a trivial privilege escalation.
  return updated;
  });
}
