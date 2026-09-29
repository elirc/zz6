# Load-Bearing Files

## src/lib/auth/session.ts
- What it does: Resolves the active session profile into `{ profile, tenant, user, membership }`.
- What calls it: `src/app/layout.tsx`, `src/app/api/session/route.ts`, `src/app/api/policies/route.ts`, `src/app/api/exceptions/route.ts`, `src/app/api/reports/compliance/route.ts`.
- What it calls: `src/lib/mock/mock-db.ts` and Next.js cookies.
- What would break or become insecure if this file were wrong: Requests could run without a tenant context or allow non-members into tenant data.
- What a junior engineer would likely miswrite here: They would stop after finding a user and forget to verify membership in the active tenant.

## src/lib/auth/permissions.ts
- What it does: Centralizes the permission vocabulary and role-to-permission mapping.
- What calls it: `src/services/policy-service.ts`, `src/services/acknowledgment-service.ts`, `src/services/exception-service.ts`, `src/services/report-service.ts`.
- What it calls: `src/lib/errors/app-error.ts`.
- What would break or become insecure if this file were wrong: RBAC would become inconsistent, and unauthorized viewers could create policies or review exceptions.
- What a junior engineer would likely miswrite here: They would compare roles directly in services instead of giving the codebase a shared permission layer.

## src/services/policy-service.ts
- What it does: Lists policies, creates policies, publishes new versions, fans out acknowledgments, and emits audit logs.
- What calls it: `src/app/api/policies/route.ts`, `src/app/api/policies/[policyId]/versions/route.ts`, `src/services/report-service.ts`, `src/services/dashboard-service.ts`.
- What it calls: `src/lib/auth/permissions.ts`, `src/repositories/policy-repository.ts`, `src/repositories/acknowledgment-repository.ts`, `src/repositories/audit-log-repository.ts`.
- What would break or become insecure if this file were wrong: Policy version history, assignment fan-out, and authoring permissions would all drift or leak.
- What a junior engineer would likely miswrite here: They would publish a version without archiving the old one or creating new acknowledgment records.

## src/services/exception-service.ts
- What it does: Creates employee exception requests and reviews them with a guarded state transition.
- What calls it: `src/app/api/exceptions/route.ts`, `src/app/api/exceptions/[exceptionId]/decision/route.ts`, `src/services/dashboard-service.ts`, `src/services/report-service.ts`.
- What it calls: `src/lib/auth/permissions.ts`, `src/repositories/exception-repository.ts`, `src/repositories/acknowledgment-repository.ts`, `src/repositories/audit-log-repository.ts`.
- What would break or become insecure if this file were wrong: Employees could request exceptions for other users, or reviewers could rewrite already-decided history.
- What a junior engineer would likely miswrite here: They would treat review as a plain status update and forget the `PENDING` transition guard.

## src/repositories/policy-repository.ts
- What it does: Encapsulates policy and policy-version persistence with tenant-scoped access patterns.
- What calls it: `src/services/policy-service.ts`, `src/services/report-service.ts`.
- What it calls: `src/lib/mock/mock-db.ts`.
- What would break or become insecure if this file were wrong: A single missing tenant filter would leak another tenant’s policies or versions.
- What a junior engineer would likely miswrite here: They would look up by `policyId` only and assume IDs are globally safe forever.

## src/services/report-service.ts
- What it does: Produces the tenant report that operations, auditors, and legal stakeholders would actually consume.
- What calls it: `src/app/api/reports/compliance/route.ts`.
- What it calls: `src/repositories/policy-repository.ts`, `src/repositories/acknowledgment-repository.ts`, `src/repositories/exception-repository.ts`, `src/services/policy-service.ts`, `src/services/acknowledgment-service.ts`, `src/services/exception-service.ts`.
- What would break or become insecure if this file were wrong: Completion metrics, overdue counts, and pending exception views would be misleading or cross-tenant.
- What a junior engineer would likely miswrite here: They would compute business metrics in the UI instead of the backend.

## src/app/api/policies/route.ts
- What it does: Shows the intended route boundary for list and create flows.
- What calls it: `src/hooks/use-policies.ts`.
- What it calls: `src/lib/auth/session.ts`, `src/lib/validation/policy-schemas.ts`, `src/services/policy-service.ts`, `src/services/session-service.ts`.
- What would break or become insecure if this file were wrong: Validation could move out of the boundary or route-local logic could bypass service-layer permissions.
- What a junior engineer would likely miswrite here: They would put create logic directly in the route because it feels “close to the request.”

## src/components/layout/session-switcher.tsx
- What it does: Changes active personas and clears client caches before refreshing the shell.
- What calls it: `src/components/layout/app-shell.tsx`.
- What it calls: `/api/session`, React Query’s `queryClient.clear()`, and `router.refresh()`.
- What would break or become insecure if this file were wrong: The UI could show one tenant’s cached data under another tenant’s header after persona switches.
- What a junior engineer would likely miswrite here: They would update the cookie and assume that alone updates client-side state safely.
