import { hasPermission } from "@/lib/auth/permissions";
/**
 * What this file does: Composes the dashboard response from session, policy, acknowledgment, exception, and audit data.
 * What calls it: `src/app/api/dashboard/route.ts`.
 * What it calls: Session service, policy/acknowledgment/exception services, and audit log repository.
 * Junior pitfall: Letting the page fire five unrelated requests for data that belongs to one coherent backend view model.
 */

import { listSessionProfiles } from "@/lib/auth/session";
import { getMockDb } from "@/lib/mock/mock-db";
import { listAuditLogsByTenant } from "@/repositories/audit-log-repository";
import { listAcknowledgmentsForViewer } from "@/services/acknowledgment-service";
import { countPendingExceptions } from "@/services/exception-service";
import { listPoliciesForViewer } from "@/services/policy-service";
import { toViewerSummary } from "@/services/session-service";
import type { DashboardResponse } from "@/types/contracts";
import type { SessionContext } from "@/types/domain";

export function getDashboard(session: SessionContext): DashboardResponse {
  const policies = listPoliciesForViewer(session);
  const myAcknowledgments = listAcknowledgmentsForViewer(session);
  const auditLogs = hasPermission(session, "audit:read") ? listAuditLogsByTenant(session.tenant.id).slice(0, 6) : [];
  const db = getMockDb();

  return {
    viewer: toViewerSummary(session),
    profiles: listSessionProfiles(),
    summary: {
      totalPolicies: policies.length,
      dueAcknowledgments: myAcknowledgments.filter((item) => item.status === "PENDING").length,
      overdueAcknowledgments: myAcknowledgments.filter((item) => item.status === "OVERDUE").length,
      pendingExceptions: countPendingExceptions(session),
    },
    recentPolicies: policies.slice(0, 5),
    myAcknowledgments: myAcknowledgments.slice(0, 6),
    recentAuditLogs: auditLogs.map((log) => ({
      id: log.id,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      actorName: db.users.find((user) => user.id === log.actorUserId)?.fullName ?? "Unknown",
      occurredAt: log.occurredAt,
    })),
  };
}
