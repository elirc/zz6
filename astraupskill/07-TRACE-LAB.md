# Trace a nested publication that fails at its last audit

Start with the compliance-manager demo session and take a complete database snapshot. Call createPolicyWithInitialVersion with a unique key, valid content, two target roles, a ten-day acknowledgment window and a valid effective timestamp. The permission and runtime schema checks run before entering the outer transaction. The transaction activates a cloned database graph.

The service creates the parent policy and calls publishPolicyVersion. That call validates its publication input and joins the already active transaction. It does not create a second independent commit. Publication locates the parent in the working graph, computes its version number, due date and unique recipients, archives any predecessor, appends the version, updates the parent pointer and adds recipient acknowledgments.

Allow the publication audit to succeed. Now inject failure when the final policy-created audit asks for an ID. At this moment the working graph contains a valid-looking policy, version, recipients and publication event. The nested publication has returned, but the outer transaction has not completed. The exception travels out of the callback, and withMockTransaction restores the graph that existed before the parent policy was created.

Inspect a fresh snapshot. No parent, new version, recipient or audit from that failed create may remain. The previous policies and exception records must also be byte-for-byte equivalent at the data level. A test that only checks whether the new policy disappeared could overlook leaked acknowledgments or a misleading publication audit.

Remove the injection and repeat the same request. The successful response should contain a policy whose currentVersionId matches its version. Stored acknowledgments should reference that version and share the expected due date. The event order should be publication followed by policy creation. Explain how this ordering describes one completed workflow without claiming an email was sent or a SQL commit occurred.

## Source excerpt

From [src/services/policy-service.ts](../src/services/policy-service.ts).

```ts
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
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
