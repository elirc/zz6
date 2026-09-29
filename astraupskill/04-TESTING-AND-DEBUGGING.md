# Make late failures observable before proving rollback

The new workflow suite invokes actual services and repositories against the mock database. Each test resets the seed, and snapshots use structuredClone so an expected object cannot mutate along with the implementation. This matters because a shallow copy of an array would still share the policy, acknowledgment and audit objects being changed.

Input cases exercise malformed dates, impossible calendar dates, nonfinite or fractional windows, zero days, unknown roles, empty role lists and duplicate roles. Both create and publish must reject these values without leaving any database differences. Success coverage checks the current version pointer, incrementing version numbers, prior version archiving, unique user recipients, exact due date and the ordered publication and creation audit events.

Failure injection uses the existing ID-generation dependency rather than a test-only bypass in the service. The injected function checks that the workflow has already created a recipient or changed an exception before it throws. An additional flag proves the test reached that late point. Without that flag, a setup error could cause an early throw and make a rollback assertion pass without exercising rollback at all.

Other cases cover missing and inconsistent links, wrong tenant, wrong requester, nonreviewer roles, repeated terminal decisions and acknowledgment retries. Employee dashboard tests add a peer's pending request and assert the employee count stays unchanged while the manager count increases. The audit feed must also remain empty for a viewer without permission.

Run npm test for the complete finite suite, typecheck for static contracts and the production build for framework integration. Check runner totals and the saved command exit status separately. A failed dependency installation is not a failing business assertion; preserve its log and repair the install before interpreting test results. VERIFICATION links only completed passing commands accepted for delivery.

## Source excerpt

From [src/tests/workflow-atomicity.test.ts](../src/tests/workflow-atomicity.test.ts).

```ts
test("nested creation rolls back publication when final policy audit fails",()=>{
 const before=snapshot();const random=Math.random;let reached=false;
 mock.method(Math,"random",()=>{if(getMockDb().auditLogs.length>before.auditLogs.length){reached=true;throw new Error("final audit failure");}return random();});
 assert.throws(()=>createPolicyWithInitialVersion(manager(),input),/final audit failure/);assert.equal(reached,true);assert.deepEqual(snapshot(),before);
});
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
