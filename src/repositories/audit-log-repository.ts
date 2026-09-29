/**
 * What this file does: Persists audit log records for compliance-relevant actions.
 * What calls it: Services after successful mutations like publishing, acknowledging, and reviewing exceptions.
 * What it calls: The mock database and ID generator.
 * Junior pitfall: Logging before the mutation succeeds and creating audit events for work that never committed.
 */

import { generateId, getMockDb } from "@/lib/mock/mock-db";
import type { AuditLog } from "@/types/domain";

export function createAuditLog(
  input: Omit<AuditLog, "id" | "occurredAt">,
): AuditLog {
  const db = getMockDb();
  const log: AuditLog = {
    ...input,
    id: generateId("audit"),
    occurredAt: new Date().toISOString(),
  };

  db.auditLogs.push(log);
  return log;
}

export function listAuditLogsByTenant(tenantId: string): AuditLog[] {
  const db = getMockDb();
  return db.auditLogs
    .filter((log) => log.tenantId === tenantId)
    .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt));
}

// ⚠️ SENIOR NOTE: Audit tables are often the first place engineers forget tenant scoping because they feel "global."
