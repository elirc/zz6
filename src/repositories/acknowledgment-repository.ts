/**
 * What this file does: Encapsulates tenant-scoped acknowledgment persistence and lookup patterns.
 * What calls it: Acknowledgment, exception, dashboard, and reporting services.
 * What it calls: The mock database and ID generator.
 * Junior pitfall: Updating acknowledgment status without verifying the record belongs to the active tenant and user.
 */

import { generateId, getMockDb } from "@/lib/mock/mock-db";
import type { Acknowledgment } from "@/types/domain";

export function listAcknowledgmentsByTenant(tenantId: string): Acknowledgment[] {
  const db = getMockDb();
  // This tenant filter is the mock equivalent of the `where: { tenantId }` clause a Prisma repository would carry.
  return db.acknowledgments.filter((acknowledgment) => acknowledgment.tenantId === tenantId);
}

export function listAcknowledgmentsByUser(
  tenantId: string,
  userId: string,
): Acknowledgment[] {
  return listAcknowledgmentsByTenant(tenantId).filter(
    (acknowledgment) => acknowledgment.userId === userId,
  );
}

export function findAcknowledgmentById(
  tenantId: string,
  acknowledgmentId: string,
): Acknowledgment | undefined {
  return listAcknowledgmentsByTenant(tenantId).find(
    (acknowledgment) => acknowledgment.id === acknowledgmentId,
  );
}

export function createAcknowledgment(
  input: Omit<Acknowledgment, "id" | "createdAt">,
): Acknowledgment {
  const db = getMockDb();
  const record: Acknowledgment = {
    ...input,
    id: generateId("ack"),
    createdAt: new Date().toISOString(),
  };

  db.acknowledgments.push(record);
  return record;
}

export function updateAcknowledgment(
  tenantId: string,
  acknowledgmentId: string,
  patch: Partial<Acknowledgment>,
): Acknowledgment {
  const record = findAcknowledgmentById(tenantId, acknowledgmentId);

  if (!record) {
    throw new Error(`Acknowledgment ${acknowledgmentId} not found in tenant ${tenantId}.`);
  }

  Object.assign(record, patch);
  return record;
}

// ⚠️ SENIOR NOTE: Updating by `acknowledgmentId` alone would let one tenant mutate another tenant's deadline state.
