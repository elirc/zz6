# Guided Reading Path

## Step 1 — src/types/domain.ts
**Why read this:** This is the domain vocabulary the whole codebase shares.
**What to look for:** Role enums, status enums, and the way tenant-aware session context is modeled.
**What to trace:** `src/lib/auth/permissions.ts`, `src/services/policy-service.ts`, and `src/repositories/policy-repository.ts` all import these types.
**What a junior would likely miss:** The difference between platform role and org role is the whole permission model; collapsing them would muddy the design immediately.

## Step 2 — prisma/schema.prisma
**Why read this:** It shows the intended production database design even though runtime persistence is mock-backed.
**What to look for:** Separate `Policy` and `PolicyVersion`, tenant-scoped tables, and the `Acknowledgment` to `ExceptionRequest` link.
**What to trace:** Compare the schema to `src/repositories/*.ts` and `src/services/policy-service.ts`.
**What a junior would likely miss:** The current-version pointer on `Policy` is there so reads stay simple without losing version history.

## Step 3 — src/lib/auth/session.ts
**Why read this:** Every request passes through tenant-aware session resolution here.
**What to look for:** `getSessionContext()`, `resolveSessionContext()`, and the membership requirement for non-platform users.
**What to trace:** Called by `src/app/api/policies/route.ts`, `src/app/api/exceptions/route.ts`, `src/app/api/reports/compliance/route.ts`, and `src/app/layout.tsx`.
**Correction:** `getSessionContext()` is called directly by all seven non-session route files (the three above plus `dashboard/route.ts`, `acknowledgments/[acknowledgmentId]/route.ts`, `exceptions/[exceptionId]/decision/route.ts`, `policies/[policyId]/versions/route.ts`). `src/app/layout.tsx` does not call it directly; it calls `getSessionPayload()` in `src/services/session-service.ts:25-31`, which does. `src/app/api/session/route.ts` uses `resolveSessionContext()` and the two constants instead.
**What a junior would likely miss:** Authentication is not enough; the active tenant is part of the security boundary.
**Also look for:** line 18. With no cookie, the code does not reject the request; it picks `profile-acme-compliance`, a privileged role. That one `??` decides what an anonymous caller can do. See [auth-and-permissions.md Finding 1](../architecture/auth-and-permissions.md#findings).

## Step 4 — src/lib/auth/permissions.ts
**Why read this:** This file makes RBAC reviewable because the permission matrix is centralized.
**What to look for:** `orgRolePermissions`, `platformRolePermissions`, `hasPermission()`, and `requirePermission()`.
**What to trace:** Called by `src/services/policy-service.ts`, `src/services/acknowledgment-service.ts`, `src/services/exception-service.ts`, and `src/services/report-service.ts`.
**What a junior would likely miss:** Services still need resource-level ownership checks even after a permission passes.
**Also look for:** which of the eleven permissions are never checked. Only `session:switch` never appears outside this file; `acknowledgment:read:*` is checked at `acknowledgment-service.ts:24` and `audit:read` at `dashboard-service.ts:22`.

## Step 5 — src/repositories/policy-repository.ts
**Why read this:** It demonstrates the repository boundary and explicit tenant scoping.
**What to look for:** `listPoliciesByTenant()`, `findPolicyById()`, and the inline comments on tenant filters.
**What to trace:** Called by `src/services/policy-service.ts` and `src/services/report-service.ts`.
**Correction:** it is also called by `src/services/acknowledgment-service.ts:19` and `src/services/exception-service.ts:25`, which both import `listPoliciesByTenant()` and `listPolicyVersionsByTenant()` to build their view models. `dashboard-service.ts` does not import it.
**What a junior would likely miss:** Repository helpers are security-sensitive because a missing tenant filter becomes a cross-tenant leak.

## Step 6 — src/services/policy-service.ts
**Why read this:** This is the richest business-logic file in the project.
**What to look for:** `listPoliciesForViewer()`, `createPolicyWithInitialVersion()`, and `publishPolicyVersion()`.
**What to trace:** Called by `src/app/api/policies/route.ts`, `src/app/api/policies/[policyId]/versions/route.ts`, `src/services/report-service.ts`, and `src/services/dashboard-service.ts`.
**What a junior would likely miss:** Publishing a policy version is not one write; it is a mini-transaction with versioning, fan-out, and audit logging.

## Step 7 — src/services/exception-service.ts
**Why read this:** It shows a real state machine instead of plain CRUD.
**What to look for:** `requestException()`, `reviewException()`, and the `record.status !== "PENDING"` guard.
**What to trace:** Called by `src/app/api/exceptions/route.ts`, `src/app/api/exceptions/[exceptionId]/decision/route.ts`, and `src/services/dashboard-service.ts`.
**Addition:** also called by `src/services/report-service.ts:13,34` (`listExceptionsForViewer()`). The dashboard only uses `countPendingExceptions()`.
**What a junior would likely miss:** The approval decision also changes acknowledgment state, so the exception itself is not the only record that matters.

## Step 8 — src/services/report-service.ts
**Why read this:** It turns operational records into audit-ready metrics and views.
**What to look for:** `getComplianceReport()` and how it builds `overview`, `byPolicy`, overdue work, and pending exception sections.
**What to trace:** Called by `src/app/api/reports/compliance/route.ts`.
**What a junior would likely miss:** Reporting logic is business logic, not presentation fluff.

## Step 9 — src/app/api/policies/route.ts
**Why read this:** This file is the clearest example of the route-to-service boundary.
**What to look for:** Session resolution, Zod parsing, and the absence of business logic in the route itself.
**What to trace:** Calls `getSessionContext()`, `createPolicySchema.parse()`, `createPolicyWithInitialVersion()`, and `toViewerSummary()`.
**What a junior would likely miss:** The route should orchestrate, not decide business rules.

## Step 10 — src/components/layout/session-switcher.tsx
**Why read this:** It connects the server-auth model to client caching behavior.
**What to look for:** The call to `/api/session`, `queryClient.clear()`, and `router.refresh()`.
**What to trace:** Rendered by `src/components/layout/app-shell.tsx`, which is mounted from `src/app/layout.tsx`.
**What a junior would likely miss:** Switching auth context without clearing client caches leaves the UI in a half-switched state.

## Step 11 — src/components/policies/policies-screen.tsx
**Why read this:** It shows what good React components look like when business logic already has a home.
**What to look for:** Thin form handling, mutation calls, and the absence of permission decisions beyond display logic.
**What to trace:** Calls hooks from `src/hooks/use-policies.ts`, which call `src/app/api/policies/route.ts` and `src/app/api/policies/[policyId]/versions/route.ts`.
**What a junior would likely miss:** UI visibility checks are not security; the server still decides what is actually allowed.

## Step 12 — src/tests/exception-state-transition.test.ts
**Why read this:** It captures one of the highest-value non-CRUD rules in the codebase.
**What to look for:** The first review call, the second rejected review call, and the expected `AppError`.
**What to trace:** Calls `reviewException()` in `src/services/exception-service.ts`, which in turn touches `src/repositories/exception-repository.ts` and `src/repositories/acknowledgment-repository.ts`.
**What a junior would likely miss:** Good tests pin down state-machine edges, not just happy-path object creation.
