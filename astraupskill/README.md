# Publish a policy as one completed workflow

This compliance portal demonstrates tenant-scoped policies, version publication, required acknowledgments and exemption review. Its repositories operate on a mutable in-memory database. A Prisma schema exists in the project, but the service paths discussed here do not execute SQL. The course teaches how to make this particular demo's compound changes coherent without claiming database durability.

The initial publication sequence archived the current version, appended a new version and updated the policy pointer before calculating each recipient's deadline. An invalid effective date could therefore fail after important state had changed. Creating a policy first introduced another failure boundary: the policy could remain even though its initial publication failed. Exception review had a similar ordering problem, changing the decision before verifying its linked acknowledgment.

The completed services parse their runtime inputs directly and use a synchronous transaction over a cloned working database. Nested policy creation and publication share that working copy. A thrown error restores the predecessor graph. Successful results are cloned before being returned, preventing callers from changing retained roles or other nested values through a response reference. Publication also computes its due date and unique recipients before mutating version history.

You should understand TypeScript objects, arrays, exceptions and simple tenant predicates before starting. Read the map and worked change before attempting the exercises. Run the finite test suite and follow the evidence links in VERIFICATION. The tests compare independent snapshots of the entire database, including audit records, instead of inspecting only the record nearest the failure.

The demo session switcher remains a teaching feature. No external policy service, email delivery or durable database is contacted. A successful local transaction protects this process's workflow, while persistence across restart, cross-process coordination and real authentication remain separate implementation concerns.

## Source excerpt

From [src/lib/mock/mock-db.ts](../src/lib/mock/mock-db.ts).

```ts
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
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
