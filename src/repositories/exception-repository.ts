/**
 * What this file does: Stores exception requests and their review outcomes with strict tenant scoping.
 * What calls it: `src/services/exception-service.ts` and reporting/dashboard services.
 * What it calls: The mock database and ID generator.
 * Junior pitfall: Treating exception requests as child records of acknowledgments only and forgetting they still need tenant filters.
 */

import { generateId, getMockDb } from "@/lib/mock/mock-db";
import type { ExceptionRequest } from "@/types/domain";

export function listExceptionsByTenant(tenantId: string): ExceptionRequest[] {
  const db = getMockDb();
  return db.exceptionRequests.filter((record) => record.tenantId === tenantId);
}

export function listExceptionsByRequester(
  tenantId: string,
  requesterUserId: string,
): ExceptionRequest[] {
  return listExceptionsByTenant(tenantId).filter(
    (record) => record.requesterUserId === requesterUserId,
  );
}

export function findExceptionById(
  tenantId: string,
  exceptionId: string,
): ExceptionRequest | undefined {
  return listExceptionsByTenant(tenantId).find((record) => record.id === exceptionId);
}

export function findExceptionByAcknowledgment(
  tenantId: string,
  acknowledgmentId: string,
): ExceptionRequest | undefined {
  return listExceptionsByTenant(tenantId).find(
    (record) => record.acknowledgmentId === acknowledgmentId,
  );
}

export function createExceptionRequest(
  input: Omit<ExceptionRequest, "id" | "requestedAt" | "reviewedAt">,
): ExceptionRequest {
  const db = getMockDb();
  const record: ExceptionRequest = {
    ...input,
    id: generateId("exception"),
    requestedAt: new Date().toISOString(),
    reviewedAt: null,
  };

  db.exceptionRequests.push(record);
  return record;
}

export function updateExceptionRequest(
  tenantId: string,
  exceptionId: string,
  patch: Partial<ExceptionRequest>,
): ExceptionRequest {
  const record = findExceptionById(tenantId, exceptionId);

  if (!record) {
    throw new Error(`Exception ${exceptionId} not found in tenant ${tenantId}.`);
  }

  Object.assign(record, patch);
  return record;
}

// ⚠️ SENIOR NOTE: State transitions belong in the service, but the repository still enforces tenant scoping so services can't "forget" it.
