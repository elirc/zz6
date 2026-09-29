# Request Lifecycle

Request: Employee acknowledges a policy from the dashboard
1. `src/app/api/acknowledgments/[acknowledgmentId]/route.ts` — reads the route param, parses the JSON body with `acknowledgePolicySchema`, and resolves the active session with `getSessionContext()`.
2. `src/lib/auth/session.ts` — `getSessionContext()` converts the demo session cookie into `{ profile, tenant, user, membership }`.
3. `src/lib/validation/acknowledgment-schemas.ts` — `acknowledgePolicySchema.parse()` validates the optional note.
4. `src/services/acknowledgment-service.ts` — `acknowledgePolicy()` checks `acknowledgment:acknowledge:self`, verifies the record belongs to the current user, and enforces the exempted-record guard.
5. `src/repositories/acknowledgment-repository.ts` — `findAcknowledgmentById()` and `updateAcknowledgment()` read and mutate the tenant-scoped acknowledgment.
6. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `acknowledgment.completed`.
7. Returns `200` with the updated acknowledgment record.

Request: Compliance manager publishes a new policy version
1. `src/app/api/policies/[policyId]/versions/route.ts` — resolves the route param, parses the body with `publishPolicyVersionSchema`, and calls `publishPolicyVersion()`.
2. `src/lib/auth/session.ts` — `getSessionContext()` resolves the tenant-aware viewer.
3. `src/lib/validation/policy-schemas.ts` — `publishPolicyVersionSchema.parse()` validates change summary, body, target roles, deadline window, and effective date.
4. `src/services/policy-service.ts` — `publishPolicyVersion()` checks `policy:publish`, computes the next version number, archives the current version, and decides which memberships receive new acknowledgments.
5. `src/repositories/policy-repository.ts` — `findPolicyById()`, `listVersionsForPolicy()`, `archiveCurrentPolicyVersion()`, `createPolicyVersion()`, `updatePolicyCurrentVersion()`, and `listMembershipsByRoles()` perform tenant-scoped reads and writes.
6. `src/repositories/acknowledgment-repository.ts` — `createAcknowledgment()` fan-outs one obligation per targeted membership.
7. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `policy.version.published`.
8. Returns `201` with the new version record.

Request: Employee requests a policy exception
1. `src/app/api/exceptions/route.ts` — parses `createExceptionRequestSchema` and resolves session.
2. `src/lib/auth/session.ts` — `getSessionContext()` resolves the active tenant and viewer.
3. `src/lib/validation/exception-schemas.ts` — `createExceptionRequestSchema.parse()` validates the acknowledgment reference, reason, and business justification.
4. `src/services/exception-service.ts` — `requestException()` checks `exception:request:self`, verifies the acknowledgment belongs to the current user, and rejects duplicate requests on the same acknowledgment.
5. `src/repositories/acknowledgment-repository.ts` — `findAcknowledgmentById()` confirms the acknowledgment exists in the active tenant and `updateAcknowledgment()` stores the linked exception ID.
6. `src/repositories/exception-repository.ts` — `findExceptionByAcknowledgment()` prevents duplicates and `createExceptionRequest()` persists the pending request.
7. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `exception.requested`.
8. Returns `201` with the created exception request.

Request: Employee tries to create a policy and is rejected
1. `src/app/api/policies/route.ts` — parses the body and resolves the session.
2. `src/lib/auth/session.ts` — `getSessionContext()` resolves the employee viewer.
3. `src/lib/validation/policy-schemas.ts` — `createPolicySchema.parse()` accepts the shape, so the request continues to business rules.
4. `src/services/policy-service.ts` — `createPolicyWithInitialVersion()` calls `requirePermission(session, "policy:create")`.
5. `src/lib/auth/permissions.ts` — `requirePermission()` throws `AppError(403, "FORBIDDEN", ...)` because `EMPLOYEE` is not mapped to `policy:create`.
6. `src/lib/http/api.ts` — `handleRouteError()` turns the `AppError` into a `403` JSON response.
7. Returns `403` with `{ error: { code: "FORBIDDEN", ... } }`.
