# A working copy, a preflight and a stable retry

Preflight means validating everything that can be known before the first mutation. For publication this includes a real effective date, a finite whole-day acknowledgment window, known unique target roles, a computable deadline and the selected recipients. Runtime schemas belong in the service as well as the route because tests, jobs or later callers may invoke a service directly.

A transaction supplies a second defense: even valid preflight cannot prevent every later failure. ID generation or audit creation can throw after a version and some acknowledgments have been created. withMockTransaction first saves the existing graph and makes a cloned working graph active. A successful callback returns a cloned result. A thrown error restores the saved graph. All service callbacks here are synchronous, so JavaScript does not suspend them midway through a mutation sequence.

Nested calls join the same transaction rather than publishing an independent inner commit. This matters when creating a policy: publication can finish and append its audit, but the outer policy audit can still fail. The whole create operation must disappear in that case. Tests inject precisely that late failure and compare the complete state with the prior snapshot.

Stable retry is another distinct contract. Repeating an acknowledgment that already succeeded should preserve its original acknowledgedAt and audit count. It is not a new acknowledgment event. An exempted record remains ineligible for acknowledgment. A reviewed exception also remains terminal; a second review cannot reverse the original decision.

The implementation is not a database transaction engine. It does not provide isolation between multiple Node processes, survive a crash or undo a real external message. No asynchronous provider operation belongs inside this synchronous working-copy callback. The explicit scope is enough to make the demo consistent while keeping its operational limits visible.

## Source excerpt

From [src/services/acknowledgment-service.ts](../src/services/acknowledgment-service.ts).

```ts
  if (acknowledgment.status === "EXEMPTED") {
    throw new AppError(409, "ACKNOWLEDGMENT_EXEMPTED", "Exempted policies do not require acknowledgment.");
  }

  if (acknowledgment.status === "ACKNOWLEDGED") return acknowledgment;
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
