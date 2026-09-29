# Review the complete committed graph

The recipient exercise should produce one acknowledgment per distinct user in the selected tenant whose membership role is targeted. The service removes duplicate user IDs before beginning writes. The deadline is computed once from the effective instant using UTC calendar-day addition, so all recipients of a version receive the same dueAt. The audit records that actual recipient count.

For rollback, the important comparison is a fresh read of getMockDb after the exception. The transaction restores the prior graph, while the discarded working graph may still exist in a test's local reference. Reading a discarded reference is not evidence of committed state. The failure flag and the independent initial snapshot together prove that mutations happened inside the draft and were not published.

For exception relationships, all relevant IDs must agree within the tenant. A pending exception linked to a peer's acknowledgment must not be allowed to exempt that peer simply because the reviewer has tenant permission. Acknowledgment state and current published version eligibility are checked separately from link consistency. Both sets of checks precede decision mutation.

The retry exercise preserves acknowledgedAt and the number of completion audit events. A second optional note is not appended to history because the command represents the same completed action. If notes need later editing, that should be a distinct command with its own permission, state policy and audit trail. Exempted records reject acknowledgment attempts, and reviewed exceptions reject further review.

During code review, locate every mutation in create, publish, request, review and acknowledge. Each belongs inside withMockTransaction. Verify that direct-call parsing remains present even though routes validate their payloads too. Check that no helper caches the mutable store before the transaction begins. Finally inspect employee summaries and the dashboard audit permission rather than assuming repository tenant filters also provide self scope.

## Source excerpt

From [src/services/policy-service.ts](../src/services/policy-service.ts).

```ts
  const dueAt = addDays(input.effectiveAt, input.ackWindowDays);
  const assignees = listMembershipsByRoles(session.tenant.id, input.requiredRoles)
    .filter((membership, index, all) => all.findIndex(item => item.userId === membership.userId) === index);

  archiveCurrentPolicyVersion(session.tenant.id, policy.id, policy.currentVersionId);
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
