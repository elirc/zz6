# Find the transaction, tenant predicates and read models

Routes under src/app/api parse request envelopes and resolve the active demo session. The services apply permissions and coordinate business workflows. Repository functions in src/repositories obtain the active mock database and include tenant IDs in their record queries. That existing tenant scope remains the foundation; this change does not replace it with broad global lookup followed by a late check.

policy-service.ts contains createPolicyWithInitialVersion and publishPolicyVersion. Both join withMockTransaction. The outer create call owns rollback for the new policy, publication, acknowledgment fan-out and both audit events. publishPolicyVersion can also run alone, in which case it owns its own transaction. policy-repository.ts contains the individual archive, create and pointer writes. acknowledgment-repository.ts stores recipient records, while audit-log-repository.ts appends completed workflow history.

exception-service.ts handles requesting and reviewing exemptions. A request links a pending exception to its acknowledgment. Review verifies that the reciprocal reference, requester, policy and version all match before changing either record. acknowledgment-service.ts enforces self ownership and implements a stable acknowledgment retry. An already acknowledged record returns its original timestamp without adding another completion audit event.

Read models also require careful scope. Employees receive their own acknowledgment and exception records. Policy summaries count only that employee's pending exceptions. dashboard-service.ts now omits the tenant audit feed when the viewer lacks audit:read, and its pending count uses the same employee scope. Managers retain tenant-level counts.

Start a trace at the exported service function, follow its permission check, then inspect where the repository obtains getMockDb. Because the active database changes while a transaction callback runs, all nested repository operations must resolve that active graph. Caching a repository's old database reference outside the callback would bypass the working copy and undermine rollback.

## Source excerpt

From [src/services/dashboard-service.ts](../src/services/dashboard-service.ts).

```ts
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
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
