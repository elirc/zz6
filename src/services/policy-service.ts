import { createPolicySchema, publishPolicyVersionSchema } from "@/lib/validation/policy-schemas";
/**
 * What this file does: Owns policy read/write business logic, including version publication and acknowledgment fan-out.
 * What calls it: Policy routes, dashboard/report services, and tests.
 * What it calls: Permission checks, policy repositories, acknowledgment repository, and audit logging.
 * Junior pitfall: Publishing a new version without archiving the old version or generating fresh acknowledgments for impacted users.
 */

import { requirePermission } from "@/lib/auth/permissions";
import { AppError } from "@/lib/errors/app-error";
import { getMockDb, withMockTransaction } from "@/lib/mock/mock-db";
import { addDays } from "@/lib/utils/date";
import {
  createAcknowledgment,
  listAcknowledgmentsByTenant,
} from "@/repositories/acknowledgment-repository";
import { createAuditLog } from "@/repositories/audit-log-repository";
import {
  archiveCurrentPolicyVersion,
  createPolicy,
  createPolicyVersion,
  findPolicyById,
  findPolicyByKey,
  listMembershipsByRoles,
  listPoliciesByTenant,
  listPolicyVersionsByTenant,
  listVersionsForPolicy,
  updatePolicyCurrentVersion,
} from "@/repositories/policy-repository";
import type { PolicyListItem } from "@/types/contracts";
import type { OrgRole, SessionContext } from "@/types/domain";

export type CreatePolicyInput = {
  key: string;
  title: string;
  category: string;
  changeSummary: string;
  bodyMarkdown: string;
  requiredRoles: OrgRole[];
  ackWindowDays: number;
  effectiveAt: string;
};

export type PublishPolicyVersionInput = {
  changeSummary: string;
  bodyMarkdown: string;
  requiredRoles: OrgRole[];
  ackWindowDays: number;
  effectiveAt: string;
};

function getUserName(userId: string): string {
  return getMockDb().users.find((user) => user.id === userId)?.fullName ?? "Unknown";
}

export function listPoliciesForViewer(session: SessionContext): PolicyListItem[] {
  requirePermission(session, "policy:read");

  const policies = listPoliciesByTenant(session.tenant.id);
  const versions = listPolicyVersionsByTenant(session.tenant.id);
  const acknowledgments = listAcknowledgmentsByTenant(session.tenant.id);
  const db = getMockDb();
  const visiblePolicies: Array<PolicyListItem | null> = policies.map((policy) => {
    const currentVersion = versions.find((version) => version.id === policy.currentVersionId) ?? null;

    if (
      session.membership?.role === "EMPLOYEE" &&
      currentVersion &&
      !currentVersion.requiredRoles.includes("EMPLOYEE")
    ) {
      return null;
    }

    const ownerMembership = db.memberships.find(
      (membership) => membership.id === policy.ownerMembershipId,
    );
    const ownerName = ownerMembership ? getUserName(ownerMembership.userId) : "Unknown owner";

    const employeeAck =
      session.membership?.role === "EMPLOYEE"
        ? acknowledgments.find(
            (acknowledgment) =>
              acknowledgment.policyId === policy.id &&
              acknowledgment.userId === session.user.id &&
              acknowledgment.policyVersionId === currentVersion?.id,
          ) ?? null
        : null;

    const pendingExceptions = db.exceptionRequests.filter(
      (exception) =>
        exception.tenantId === session.tenant.id &&
        exception.policyId === policy.id &&
        exception.status === "PENDING" &&
        (session.membership?.role !== "EMPLOYEE" || exception.requesterUserId === session.user.id),
    ).length;

    return {
      policyId: policy.id,
      key: policy.key,
      title: policy.title,
      category: policy.category,
      currentVersionId: currentVersion?.id ?? null,
      currentVersionNumber: currentVersion?.versionNumber ?? null,
      currentVersionStatus: currentVersion?.status ?? null,
      requiredRoles: currentVersion?.requiredRoles ?? [],
      ackWindowDays: currentVersion?.ackWindowDays ?? null,
      effectiveAt: currentVersion?.effectiveAt ?? null,
      publishedAt: currentVersion?.publishedAt ?? null,
      ownerName,
      employeeStatus: employeeAck?.status ?? null,
      pendingExceptions,
    } satisfies PolicyListItem;
  });

  return visiblePolicies
    .filter((item): item is PolicyListItem => item !== null)
    .sort((left, right) => left.title.localeCompare(right.title));
}

export function createPolicyWithInitialVersion(
  session: SessionContext,
  input: CreatePolicyInput,
) {
  requirePermission(session, "policy:create");
  input = createPolicySchema.parse(input);
  return withMockTransaction(() => {


  if (!session.membership) {
    throw new AppError(403, "POLICY_OWNER_REQUIRED", "A tenant membership is required to author policies.");
  }

  if (findPolicyByKey(session.tenant.id, input.key)) {
    throw new AppError(409, "DUPLICATE_POLICY_KEY", `Policy key ${input.key} already exists.`);
  }

  const policy = createPolicy({
    tenantId: session.tenant.id,
    ownerMembershipId: session.membership.id,
    key: input.key,
    title: input.title,
    category: input.category,
    currentVersionId: null,
  });

  const version = publishPolicyVersion(session, policy.id, {
    changeSummary: input.changeSummary,
    bodyMarkdown: input.bodyMarkdown,
    requiredRoles: input.requiredRoles,
    ackWindowDays: input.ackWindowDays,
    effectiveAt: input.effectiveAt,
  });

  createAuditLog({
    tenantId: session.tenant.id,
    actorUserId: session.user.id,
    entityType: "POLICY",
    entityId: policy.id,
    action: "policy.created",
    details: { key: policy.key, initialVersionId: version.id },
  });

  return { policy, version };
  });
}

export function publishPolicyVersion(
  session: SessionContext,
  policyId: string,
  input: PublishPolicyVersionInput,
) {
  requirePermission(session, "policy:publish");
  input = publishPolicyVersionSchema.parse(input);
  return withMockTransaction(() => {


  const policy = findPolicyById(session.tenant.id, policyId);
  if (!policy) {
    throw new AppError(404, "POLICY_NOT_FOUND", `Policy ${policyId} was not found.`);
  }

  const previousVersions = listVersionsForPolicy(session.tenant.id, policyId);
  const nextVersionNumber =
    previousVersions.length === 0
      ? 1
      : Math.max(...previousVersions.map((version) => version.versionNumber)) + 1;

  const dueAt = addDays(input.effectiveAt, input.ackWindowDays);
  const assignees = listMembershipsByRoles(session.tenant.id, input.requiredRoles)
    .filter((membership, index, all) => all.findIndex(item => item.userId === membership.userId) === index);

  archiveCurrentPolicyVersion(session.tenant.id, policy.id, policy.currentVersionId);

  const version = createPolicyVersion({
    tenantId: session.tenant.id,
    policyId: policy.id,
    versionNumber: nextVersionNumber,
    status: "PUBLISHED",
    changeSummary: input.changeSummary,
    bodyMarkdown: input.bodyMarkdown,
    requiredRoles: input.requiredRoles,
    ackWindowDays: input.ackWindowDays,
    effectiveAt: input.effectiveAt,
    publishedAt: new Date().toISOString(),
    createdByUserId: session.user.id,
  });

  updatePolicyCurrentVersion(session.tenant.id, policy.id, version.id);

  for (const membership of assignees) {
    createAcknowledgment({
      tenantId: session.tenant.id,
      policyId: policy.id,
      policyVersionId: version.id,
      userId: membership.userId,
      status: "PENDING",
      dueAt,
      acknowledgedAt: null,
      exceptionId: null,
    });
  }

  createAuditLog({
    tenantId: session.tenant.id,
    actorUserId: session.user.id,
    entityType: "POLICY_VERSION",
    entityId: version.id,
    action: "policy.version.published",
    details: {
      policyId: policy.id,
      versionNumber: version.versionNumber,
      assigneeCount: assignees.length,
    },
  });

  // ⚠️ SENIOR NOTE: Publication is the write-heavy edge of this domain. In a real DB, the archive/update/create fan-out belongs in one transaction.
  return version;
  });
}
