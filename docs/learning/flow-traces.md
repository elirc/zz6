# Flow Traces

## Flow: Employee acknowledges an assigned policy
1. `src/components/dashboard/dashboard-screen.tsx` — click handler calls `acknowledgeMutation.mutate()`.
2. `src/hooks/use-acknowledgments.ts` — `useAcknowledgePolicy()` fires `POST /api/acknowledgments/[acknowledgmentId]`.
3. `src/app/api/acknowledgments/[acknowledgmentId]/route.ts` — route handler resolves session, parses `acknowledgePolicySchema`, and calls `acknowledgePolicy()`.
4. `src/lib/auth/session.ts` — `getSessionContext()` resolves the active tenant-aware viewer.
5. `src/lib/validation/acknowledgment-schemas.ts` — `acknowledgePolicySchema.parse()` validates the request body.
6. `src/services/acknowledgment-service.ts` — `acknowledgePolicy()` checks permission, verifies record ownership, and applies the state change.
7. `src/repositories/acknowledgment-repository.ts` — `findAcknowledgmentById()` and `updateAcknowledgment()` read and update the tenant-scoped record.
8. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `acknowledgment.completed`.
9. Returns the updated acknowledgment, then `src/hooks/use-acknowledgments.ts` invalidates `dashboard`, `policies`, `exceptions`, and `compliance-report`.

## Flow: Compliance manager publishes a new policy version
1. `src/components/policies/policies-screen.tsx` — publish form submit handler calls `publishPolicyVersion.mutate()`.
2. `src/hooks/use-policies.ts` — `usePublishPolicyVersion()` fires `POST /api/policies/[policyId]/versions`.
3. `src/app/api/policies/[policyId]/versions/route.ts` — route handler resolves params, parses `publishPolicyVersionSchema`, and calls `publishPolicyVersion()`.
4. `src/lib/auth/session.ts` — `getSessionContext()` resolves the active tenant.
5. `src/lib/validation/policy-schemas.ts` — `publishPolicyVersionSchema.parse()` validates the new version payload.
6. `src/services/policy-service.ts` — `publishPolicyVersion()` checks `policy:publish`, computes the next version number, archives the old current version, and chooses assignees.
7. `src/repositories/policy-repository.ts` — `findPolicyById()`, `listVersionsForPolicy()`, `archiveCurrentPolicyVersion()`, `createPolicyVersion()`, `updatePolicyCurrentVersion()`, and `listMembershipsByRoles()` execute tenant-scoped data access.
8. `src/repositories/acknowledgment-repository.ts` — `createAcknowledgment()` creates one obligation per targeted membership.
9. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `policy.version.published`.
10. Returns the new version, then `src/hooks/use-policies.ts` invalidates affected caches.

## Flow: Employee is rejected when trying to create a policy
1. `src/components/policies/policies-screen.tsx` — if the UI were bypassed and an employee still posted the form, the request would hit the same route.
2. `src/hooks/use-policies.ts` — `useCreatePolicy()` sends `POST /api/policies`.
3. `src/app/api/policies/route.ts` — route handler parses `createPolicySchema` and calls `createPolicyWithInitialVersion()`.
4. `src/lib/auth/session.ts` — `getSessionContext()` resolves an employee viewer.
5. `src/lib/validation/policy-schemas.ts` — `createPolicySchema.parse()` accepts the body shape.
6. `src/services/policy-service.ts` — `createPolicyWithInitialVersion()` calls `requirePermission(session, "policy:create")`.
7. `src/lib/auth/permissions.ts` — `requirePermission()` throws `AppError(403, "FORBIDDEN", ...)` because `EMPLOYEE` is not mapped to `policy:create`.
8. `src/lib/http/api.ts` — `handleRouteError()` converts the exception to a `403` JSON response.

## Flow: Compliance manager reviews an exception
1. `src/components/exceptions/exceptions-screen.tsx` — approve or reject button calls `reviewException.mutate()`.
2. `src/hooks/use-exceptions.ts` — `useReviewException()` sends `POST /api/exceptions/[exceptionId]/decision`.
3. `src/app/api/exceptions/[exceptionId]/decision/route.ts` — route handler resolves session, parses `reviewExceptionSchema`, and calls `reviewException()`.
4. `src/lib/auth/session.ts` — `getSessionContext()` resolves the reviewer and active tenant.
5. `src/lib/validation/exception-schemas.ts` — `reviewExceptionSchema.parse()` validates `decision` and `decisionNote`.
6. `src/services/exception-service.ts` — `reviewException()` checks permission, enforces the `PENDING`-only state transition, and decides the next exception status.
7. `src/repositories/exception-repository.ts` — `findExceptionById()` and `updateExceptionRequest()` read and update the tenant-scoped exception request.
8. `src/repositories/acknowledgment-repository.ts` — `findAcknowledgmentById()` loads the linked acknowledgment and `updateAcknowledgment()` marks it `EXEMPTED` on approval.
9. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `exception.approved` or `exception.rejected`.
10. Returns the reviewed exception and invalidates dependent query caches.

## Flow: Persona switch updates auth context and client caches
1. `src/components/layout/session-switcher.tsx` — select change calls `switchProfile()`.
2. `src/app/api/session/route.ts` — `POST` parses `switchSessionSchema`, validates the profile through `resolveSessionContext()`, and sets the cookie.
3. `src/lib/auth/session.ts` — `resolveSessionContext()` ensures the selected profile still maps to a valid tenant-aware viewer.
4. `src/components/layout/session-switcher.tsx` — `queryClient.clear()` removes stale tenant/user caches, then `router.refresh()` re-renders the shell under the new viewer.
