/**
 * What this file does: Hosts the in-memory persistence layer used by repositories during local learning runs.
 * What calls it: Repository modules pull the singleton store from here before filtering or mutating records.
 * What it calls: The seed dataset in `src/lib/mock/seed-data.ts`.
 * Junior pitfall: Recreating the store per request and wondering why changes disappear between route handler calls.
 */

import {
  seedAcknowledgments,
  seedAuditLogs,
  seedExceptionRequests,
  seedMemberships,
  seedPolicies,
  seedPolicyVersions,
  seedSessionProfiles,
  seedTenants,
  seedUsers,
} from "@/lib/mock/seed-data";
import type {
  Acknowledgment,
  AuditLog,
  ExceptionRequest,
  Membership,
  Policy,
  PolicyVersion,
  SessionProfile,
  Tenant,
  User,
} from "@/types/domain";

export type MockDb = {
  tenants: Tenant[];
  users: User[];
  memberships: Membership[];
  sessionProfiles: SessionProfile[];
  policies: Policy[];
  policyVersions: PolicyVersion[];
  acknowledgments: Acknowledgment[];
  exceptionRequests: ExceptionRequest[];
  auditLogs: AuditLog[];
};

declare global {
  var __compliancePortalMockDb__: MockDb | undefined;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createMockDb(): MockDb {
  return {
    tenants: clone(seedTenants),
    users: clone(seedUsers),
    memberships: clone(seedMemberships),
    sessionProfiles: clone(seedSessionProfiles),
    policies: clone(seedPolicies),
    policyVersions: clone(seedPolicyVersions),
    acknowledgments: clone(seedAcknowledgments),
    exceptionRequests: clone(seedExceptionRequests),
    auditLogs: clone(seedAuditLogs),
  };
}

export function getMockDb(): MockDb {
  if (!globalThis.__compliancePortalMockDb__) {
    globalThis.__compliancePortalMockDb__ = createMockDb();
  }

  // ⚠️ SENIOR NOTE: This is intentionally mutable demo storage. A real repository must move these writes behind transactions.
  return globalThis.__compliancePortalMockDb__;
}

export function resetMockDb(): void {
  globalThis.__compliancePortalMockDb__ = createMockDb();
}

export function generateId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

// Nested service calls join the same synchronous process-local working copy.
let transactionDepth = 0;
export function withMockTransaction<T>(work: () => T): T {
  if (transactionDepth > 0) return work();
  const previous = getMockDb();
  globalThis.__compliancePortalMockDb__ = structuredClone(previous);
  transactionDepth += 1;
  try {
    const result = work();
    if (result && typeof result === "object" && "then" in result) throw new Error("Demo transactions must be synchronous.");
    return structuredClone(result);
  } catch (error) {
    globalThis.__compliancePortalMockDb__ = previous;
    throw error;
  } finally { transactionDepth -= 1; }
}
