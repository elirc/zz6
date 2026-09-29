# Preflight an exception decision before changing history

The original review path found a pending exception, selected a status, updated the exception and only afterward looked for its acknowledgment. A missing linked row therefore produced an error after decision history had already changed. An arbitrary direct-call decision string could also fall through to rejection rather than being rejected as malformed input.

The completed method first requires exception:review and parses reviewExceptionSchema. The schema admits only APPROVED or REJECTED with a bounded decision note. Inside the working-copy transaction, the service finds the exception in the active tenant and checks that it is still pending. It then finds the acknowledgment in that same tenant and compares policy ID, version ID, requester user ID and the reciprocal exception ID.

The eligibility policy is explicit: only PENDING or OVERDUE acknowledgments for the current PUBLISHED policy version can request or receive an exemption decision. Already acknowledged or exempted work is not reinterpreted through a late approval. An archived-version exception may remain historical and pending, but it cannot alter current compliance state. A future archival resolution feature would need a separate, audited command.

Once these checks pass, review updates the exception. Approval also marks the linked acknowledgment EXEMPTED; rejection leaves its existing acknowledgment status unchanged. The audit event belongs to the same transaction. If that final audit fails, neither the decision nor exemption survives. The returned exception is detached from stored state.

The tests corrupt each important relationship independently, verify the expected conflict, and compare a complete before snapshot. Another test injects failure after both approval mutations have happened and proves rollback. The existing repeated-review test remains useful: it confirms the pending-only rule was preserved while the transaction boundary was added.

## Source excerpt

From [src/services/exception-service.ts](../src/services/exception-service.ts).

```ts
  const acknowledgment = findAcknowledgmentById(session.tenant.id, record.acknowledgmentId);
  const version = listPolicyVersionsByTenant(session.tenant.id).find(item => item.id === record.policyVersionId && item.policyId === record.policyId);
  const policy = listPoliciesByTenant(session.tenant.id).find(item => item.id === record.policyId);
  if (!acknowledgment || acknowledgment.policyId !== record.policyId ||
      acknowledgment.policyVersionId !== record.policyVersionId || acknowledgment.userId !== record.requesterUserId ||
      acknowledgment.exceptionId !== record.id) {
    throw new AppError(409, "EXCEPTION_LINK_INVALID", "The linked acknowledgment is missing or inconsistent.");
  }
  if (!version || version.status !== "PUBLISHED" || policy?.currentVersionId !== version.id ||
      !["PENDING", "OVERDUE"].includes(acknowledgment.status)) {
    throw new AppError(409, "EXCEPTION_NOT_ELIGIBLE", "Only uncompleted acknowledgments for the current published version can be reviewed.");
  }
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
