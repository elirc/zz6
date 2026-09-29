/**
 * What this file does: Encapsulates tenant-scoped reads and writes for policies and policy versions.
 * What calls it: `src/services/policy-service.ts`, `src/services/report-service.ts`, and `src/services/dashboard-service.ts`.
 * What it calls: The mock database and ID generator.
 * Junior pitfall: Reading policies by ID without also filtering by tenantId, which is the classic multi-tenant data leak.
 */

import { generateId, getMockDb } from "@/lib/mock/mock-db";
import type { Membership, OrgRole, Policy, PolicyVersion } from "@/types/domain";

export function listPoliciesByTenant(tenantId: string): Policy[] {
  const db = getMockDb();
  // Tenant scope is first-class here because policy keys are only unique inside a tenant, not globally.
  return db.policies.filter((policy) => policy.tenantId === tenantId);
}

export function findPolicyById(tenantId: string, policyId: string): Policy | undefined {
  const db = getMockDb();
  // Tenant scoping stays on the repository boundary so callers do not have to remember it ad hoc.
  return db.policies.find((policy) => policy.tenantId === tenantId && policy.id === policyId);
}

export function findPolicyByKey(tenantId: string, key: string): Policy | undefined {
  const db = getMockDb();
  return db.policies.find((policy) => policy.tenantId === tenantId && policy.key === key);
}

export function listPolicyVersionsByTenant(tenantId: string): PolicyVersion[] {
  const db = getMockDb();
  return db.policyVersions.filter((version) => version.tenantId === tenantId);
}

export function listVersionsForPolicy(tenantId: string, policyId: string): PolicyVersion[] {
  const db = getMockDb();
  return db.policyVersions.filter(
    (version) => version.tenantId === tenantId && version.policyId === policyId,
  );
}

export function createPolicy(input: Omit<Policy, "id" | "createdAt" | "updatedAt">): Policy {
  const db = getMockDb();
  const policy: Policy = {
    ...input,
    id: generateId("policy"),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  db.policies.push(policy);
  return policy;
}

export function updatePolicyCurrentVersion(
  tenantId: string,
  policyId: string,
  currentVersionId: string,
): Policy {
  const policy = findPolicyById(tenantId, policyId);

  if (!policy) {
    throw new Error(`Policy ${policyId} not found in tenant ${tenantId}.`);
  }

  policy.currentVersionId = currentVersionId;
  policy.updatedAt = new Date().toISOString();
  return policy;
}

export function createPolicyVersion(
  input: Omit<PolicyVersion, "id" | "createdAt">,
): PolicyVersion {
  const db = getMockDb();
  const version: PolicyVersion = {
    ...input,
    id: generateId("version"),
    createdAt: new Date().toISOString(),
  };

  db.policyVersions.push(version);
  return version;
}

export function archiveCurrentPolicyVersion(
  tenantId: string,
  policyId: string,
  currentVersionId: string | null,
): void {
  if (!currentVersionId) {
    return;
  }

  const db = getMockDb();
  const currentVersion = db.policyVersions.find(
    (version) =>
      version.tenantId === tenantId &&
      version.policyId === policyId &&
      version.id === currentVersionId,
  );

  if (currentVersion) {
    currentVersion.status = "ARCHIVED";
  }
}

export function listMembershipsByRoles(tenantId: string, roles: OrgRole[]): Membership[] {
  const db = getMockDb();
  return db.memberships.filter(
    (membership) => membership.tenantId === tenantId && roles.includes(membership.role),
  );
}

// ⚠️ SENIOR NOTE: In a Prisma version of this repository, every `where` clause touching tenant-owned tables must include `tenantId`.
