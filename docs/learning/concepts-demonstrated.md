# Concepts Demonstrated

## Service Layer
Where to look: `src/services/policy-service.ts` — `publishPolicyVersion()` owns the versioning, acknowledgment fan-out, and audit emission rules.
Also see: `src/services/exception-service.ts` for a state-transition-heavy service.
Risk if wrong: Business rules drift into routes and UI files, making permission and audit behavior inconsistent.

## Repository Pattern
Where to look: `src/repositories/policy-repository.ts` — `listPoliciesByTenant()` and `findPolicyById()` isolate persistence and tenant filters from services.
Also see: `src/repositories/acknowledgment-repository.ts` for the acknowledgment persistence boundary.
Risk if wrong: Data access rules get duplicated, and the tenant filter becomes easy to forget in one hot path.

## Zod Validation Boundary
Where to look: `src/lib/validation/policy-schemas.ts` — `createPolicySchema` and `publishPolicyVersionSchema` validate inbound route payloads before service code runs.
Also see: `src/app/api/policies/route.ts` for where `.parse()` is called.
Risk if wrong: Invalid payloads reach services and create partial writes or misleading errors deeper in the stack.

## Auth/Session Flow
Where to look: `src/lib/auth/session.ts` — `getSessionContext()` and `resolveSessionContext()` turn the cookie into a tenant-aware viewer.
Also see: `src/app/api/session/route.ts` for session switching and cookie updates.
Risk if wrong: Requests can run without a valid active tenant or allow non-members into tenant-owned data.

## Role-Based Access Control
Where to look: `src/lib/auth/permissions.ts` — `orgRolePermissions`, `platformRolePermissions`, and `requirePermission()` define and enforce capabilities.
Also see: `src/services/acknowledgment-service.ts` for a permission check plus ownership check on top.
Risk if wrong: Users can mutate records their role should never control.

## Status Or State Transitions
Where to look: `src/services/exception-service.ts` — `reviewException()` only allows transitions from `PENDING`.
Also see: `src/tests/exception-state-transition.test.ts` for the regression test.
Risk if wrong: Review history becomes reversible and audit evidence becomes untrustworthy.

## Audit Logging
Where to look: `src/repositories/audit-log-repository.ts` — `createAuditLog()` is the write boundary for compliance events.
Also see: `src/services/policy-service.ts`, `src/services/acknowledgment-service.ts`, and `src/services/exception-service.ts` for where audit entries are emitted.
Risk if wrong: Critical actions become invisible to auditors or, worse, logs misrepresent work that never happened.

## Multi-Tenancy
Where to look: `src/lib/auth/session.ts` and `src/repositories/policy-repository.ts` — session picks the active tenant, repositories apply `tenantId` filters.
Also see: `src/tests/data-isolation.test.ts` for the tenant-leak regression test.
Risk if wrong: One customer can see another customer’s policies, acknowledgments, or reports.

## Aggregated Read Models
Where to look: `src/services/dashboard-service.ts` — `getDashboard()` builds a single view model for the overview screen.
Also see: `src/services/report-service.ts` for a heavier read model.
Risk if wrong: The frontend fires too many ad hoc queries and quietly duplicates backend business logic.

## Client Cache Invalidation
Where to look: `src/components/layout/session-switcher.tsx` — `queryClient.clear()` runs before `router.refresh()` after persona changes.
Also see: `src/hooks/use-policies.ts` and `src/hooks/use-exceptions.ts` for mutation-driven invalidation.
Risk if wrong: Users see stale data from the wrong tenant or from before a mutation completed.
