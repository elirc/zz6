# Concepts Demonstrated

Each concept lists where to look, a second example, what goes wrong without it, where this codebase itself falls short, and one exercise whose **Check** you can confirm by reading. Nothing here was executed.

## Service Layer
Where to look: `src/services/policy-service.ts:167-239` — `publishPolicyVersion()` computes the next version number (`:173-177`), archives the current version (`:179`), creates the new one (`:181-193`), repoints the policy (`:195`), fans out one acknowledgment per matching membership (`:197-209`), and writes an audit entry (`:211-222`).
Also see: `src/services/exception-service.ts:137-202` for a state-transition-heavy service.
Risk if wrong: Business rules drift into routes and UI files, making permission and audit behavior inconsistent.
Gap here: the fan-out never closes the previous version's open acknowledgments, so after a republish an employee holds a `PENDING` row for both versions (see `docs/architecture/domain-model.md`, Findings).
**Exercise — Goal:** list every write `publishPolicyVersion()` makes. **Check:** four kinds — `archiveCurrentPolicyVersion`, `createPolicyVersion`, `updatePolicyCurrentVersion`, N × `createAcknowledgment` — plus one `createAuditLog`, all inside one `withMockTransaction()` callback that restores the store if any of them throws.

## Repository Pattern
Where to look: `src/repositories/policy-repository.ts:11-26` — `listPoliciesByTenant()`, `findPolicyById()` and `findPolicyByKey()` all take `tenantId` as their first argument.
Also see: `src/repositories/acknowledgment-repository.ts:49-62` — `updateAcknowledgment()` re-finds the record through the tenant filter before patching it.
Risk if wrong: Data access rules get duplicated, and the tenant filter becomes easy to forget in one hot path.
Gap here: services bypass the repositories in a few places and read `getMockDb()` directly — `policy-service.ts:62` and `:88-93` (inline tenant filter on `exceptionRequests`), `exception-service.ts:35`, `dashboard-service.ts:23` (global `users` lookups). A Prisma swap has to replace these too.
**Exercise — Goal:** find every direct store read in services. **Check:** a search for `getMockDb()` under `src/services` returns `dashboard-service.ts`, `exception-service.ts` and `policy-service.ts` (twice: `getUserName()` at `:52` and `listPoliciesForViewer()` at `:61`).

## Zod Validation Boundary
Where to look: `src/lib/validation/policy-schemas.ts:12-42` — `createPolicySchema` and `publishPolicyVersionSchema` share `requiredRolesSchema` (1-4 org roles).
Also see: `src/app/api/policies/route.ts:30` for where `.parse()` is called.
Risk if wrong: Invalid payloads reach services and create partial writes or misleading errors.
Gap here: a `ZodError` is not an `AppError`, so `handleRouteError()` (`src/lib/http/api.ts:24-48`) turns every validation failure into a 500 with no field details. In this repository `requiredRoles` must be unique and `effectiveAt` must be a real calendar date (`policy-schemas.ts:15-19`), and services re-parse their input, but `effectiveAt` may still be in the past.
**Exercise — Goal:** predict the status for `POST /api/policies` with `key: "bad-key"`. **Check:** `createPolicySchema.parse()` throws `ZodError` (`policy-schemas.ts:26`), which falls through to the generic branch at `api.ts:38-47` → 500.

## Auth/Session Flow
Where to look: `src/lib/auth/session.ts:15-51` — `getSessionContext()` reads the profile id from a cookie and `resolveSessionContext()` turns it into `{ profile, tenant, user, membership }`.
Also see: `src/app/api/session/route.ts:23-45` for switching and cookie writes.
Risk if wrong: Requests run without a valid tenant or let non-members into tenant data.
Gap here: there is no authentication at all — the cookie is an unsigned, non-`httpOnly` profile id (`route.ts:29-33`), and a missing cookie falls back to the compliance manager (`session.ts:13`, `:18`). This is a demo switcher, not an auth system.
**Exercise — Goal:** find the default identity. **Check:** `DEFAULT_PROFILE_ID` is `"profile-acme-compliance"` (`session.ts:13`), which maps to Mara Singh, `COMPLIANCE_MANAGER` (`src/lib/mock/seed-data.ts:62-66`, `:39`).

## Role-Based Access Control
Where to look: `src/lib/auth/permissions.ts:27-91` — `orgRolePermissions`, `platformRolePermissions`, `hasPermission()` and `requirePermission()`.
Also see: `src/services/acknowledgment-service.ts:61-73` for a permission check followed by an ownership check (`acknowledgment.userId !== session.user.id`).
Risk if wrong: Users mutate records their role should never control.
Gap here: `session:switch` is never checked, and read scope is still chosen by a hard-coded `membership?.role === "EMPLOYEE"` check after the permission gate (`acknowledgment-service.ts:24-28`, `exception-service.ts:66-69`, `policy-service.ts:67`).
**Exercise — Goal:** decide who can acknowledge. **Check:** only `EMPLOYEE` (`permissions.ts:51`) and `PLATFORM_ADMIN` (all permissions, `:65`) hold `acknowledgment:acknowledge:self`; a compliance manager with her own `PENDING` row cannot acknowledge it.

## Status Or State Transitions
Where to look: `src/services/exception-service.ts:152-158` — `reviewException()` only allows review from `PENDING`.
Also see: `src/tests/exception-state-transition.test.ts:20-41` for the regression test.
Risk if wrong: Review history becomes reversible and audit evidence untrustworthy.
Gap here: acknowledgments have a weaker guard. `acknowledgePolicy()` rejects `EXEMPTED` and is idempotent for `ACKNOWLEDGED` (`acknowledgment-service.ts:75-79`), but nothing ever writes `OVERDUE` (`isPast()` in `src/lib/utils/date.ts` has no caller).
**Exercise — Goal:** list the acknowledgment statuses any code writes. **Check:** `PENDING` (`policy-service.ts:216`), `ACKNOWLEDGED` (`acknowledgment-service.ts:82`), `EXEMPTED` (`exception-service.ts:186`); `OVERDUE` appears only in seed data and filters.

## Audit Logging
Where to look: `src/repositories/audit-log-repository.ts:11-23` — `createAuditLog()` is the single write path; `:25-30` lists by tenant, newest first.
Also see: the call sites in `policy-service.ts:154-161` and `:211-222`, `acknowledgment-service.ts:86-93`, and `exception-service.ts:124-131` and `:165-172`.
Risk if wrong: Critical actions become invisible to auditors, or logs describe work that never happened.
Gap here: the audit entry is written last but inside the same `withMockTransaction()`, so a throw rolls back the mutation too; that guarantee depends on all service code being synchronous (`mock-db.ts` throws on a returned promise).
**Exercise — Goal:** confirm the audit feed respects `audit:read`. **Check:** `dashboard-service.ts:22` returns `[]` unless `hasPermission(session, "audit:read")`; `EMPLOYEE` lacks that permission (`permissions.ts:48-54`).

## Multi-Tenancy
Where to look: `src/lib/auth/session.ts:30-48` (the session picks the tenant and requires a membership unless the user is a platform admin) and every repository `find*` / `list*` function, which filters on `tenantId`.
Also see: `src/tests/data-isolation.test.ts:19-30` for the tenant-leak regression test.
Risk if wrong: One customer sees another customer's policies, acknowledgments, or reports.
Gap here: the profile list sent to every viewer (`listSessionProfiles()`, `session.ts:53-55`) includes the other tenant's people and roles, and the data-isolation test only checks one direction for one entity.
**Exercise — Goal:** explain why cross-tenant access returns 404 rather than 403. **Check:** `findExceptionById()` searches only inside `listExceptionsByTenant(tenantId)` (`src/repositories/exception-repository.ts:25-30`), so a foreign id is simply not found and `reviewException()` throws `EXCEPTION_NOT_FOUND` (`exception-service.ts:147-150`).

## Aggregated Read Models
Where to look: `src/services/dashboard-service.ts:19-45` — `getDashboard()` builds one view model for the overview screen.
Also see: `src/services/report-service.ts:19-84` for a heavier read model.
Risk if wrong: The frontend fires many ad hoc queries and duplicates backend definitions.
Gap here: the report's completion rate divides by all acknowledgments of every version (`report-service.ts:60-63`), not just current versions.
**Exercise — Goal:** compute the seeded completion rate. **Check:** Acme has five acknowledgments (`seed-data.ts:199-256`), three `ACKNOWLEDGED`, so `acknowledgmentCompletionRate` is 60.

## Client Cache Invalidation
Where to look: `src/components/layout/session-switcher.tsx:28-50` — on success `queryClient.clear()` (`:42`) runs before `router.refresh()` (`:44-46`).
Also see: `src/hooks/use-policies.ts:32-38`, `src/hooks/use-exceptions.ts:35-42` and `:63-70`, and `src/hooks/use-acknowledgments.ts:23-30`, where each mutation invalidates several keys (`dashboard`, `policies`, `exceptions`, `compliance-report`).
Risk if wrong: Users see stale data from the wrong tenant or from before a mutation.
Gap here: on failure, `switchProfile()` throws at `:38-40` without clearing anything, the `void` call at `:61` leaves the rejection unhandled, and the `<select>` already shows the new value because `setValue` ran first (`:60`). Meanwhile the server reset the cookie to the default profile (`src/app/api/session/route.ts:36-43`).
**Exercise — Goal:** find the mutation that does not invalidate the exception list. **Check:** `useCreatePolicy()` invalidates `policies`, `dashboard` and `compliance-report` only (`use-policies.ts:33-37`); every other mutation also invalidates `exceptions`.
