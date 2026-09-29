# Testing Rationale

`employee cannot create a policy` in `src/tests/auth-permissions.test.ts`

This is exactly the kind of test I would ask for in code review because the UI already hides authoring actions from employees, and weaker reviews often stop there. The real failure mode is a direct API call that bypasses the UI and reaches `createPolicyWithInitialVersion()` in `src/services/policy-service.ts`. This test proves the backend still rejects the request through `requirePermission()` in `src/lib/auth/permissions.ts`. A fuller production suite would add endpoint-level tests around `POST /api/policies`, platform-admin coverage, and audit-log assertions.

`policy schema rejects lowercase keys and too-short body text` in `src/tests/validation-boundary.test.ts`

This matters because malformed payloads are rarely caught by UI code alone. Scripts, stale clients, or admin mistakes hit APIs directly. The test keeps the Zod boundary in `src/lib/validation/policy-schemas.ts` honest and protects the service layer from invalid identifiers and paper-thin policy content. A stronger production suite would assert the exact error paths returned by the route handler and cover boundary values for `ackWindowDays`, `requiredRoles`, and `effectiveAt`.

`reviewing an already-decided exception is rejected` in `src/tests/exception-state-transition.test.ts`

This is the highest-value workflow test in the repo because exception review is not plain CRUD; it is a state machine with audit implications. The regression it guards against is subtle but serious: an engineer refactors `reviewException()` in `src/services/exception-service.ts`, removes the `PENDING` guard, and suddenly reviewers can rewrite historical decisions. A more complete suite would verify the linked acknowledgment moves to `EXEMPTED` on approval, stays unchanged on rejection, and emits the right audit event.

`globex viewer cannot see acme policies` in `src/tests/data-isolation.test.ts`

This is the test that protects the worst class of SaaS bug in the project. `listPoliciesForViewer()` in `src/services/policy-service.ts` ultimately depends on tenant-scoped reads from `src/repositories/policy-repository.ts`; this test makes sure that tenant boundary survives the full service path. A more thorough production suite would cover every repository with cross-tenant fixtures, add endpoint-level assertions on report payloads, and verify audit logs and exceptions are equally isolated.
