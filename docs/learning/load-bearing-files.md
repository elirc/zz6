# Load-Bearing Files

The files below carry the most correctness or security weight. Each entry lists what it does, who calls it, what it calls, what breaks if it is wrong, what a junior would miswrite, what to watch for today, and one exercise whose **Check** is something you can confirm by reading. Nothing was executed while writing this page.

## src/lib/auth/session.ts
- What it does: Reads the demo profile id from the `compliance_portal_demo_session` cookie (`:12`, `:15-20`) and resolves it into `{ profile, tenant, user, membership }` (`:22-51`).
- What calls it: `src/app/layout.tsx:36` (through `getSessionPayload()`), every API route under `src/app/api` (dashboard, policies, policy versions, acknowledgments, exceptions, exception decisions, reports, session), and three of the four test files through `resolveSessionContext()` (not `validation-boundary.test.ts`).
- What it calls: `src/lib/mock/mock-db.ts` and `next/headers` (imported lazily at `:16`, which is why tests can import this file without Next.js).
- What would break or become insecure if this file were wrong: Requests could run without a tenant context or let non-members into tenant data.
- What a junior engineer would likely miswrite here: Stopping after finding a user and forgetting to verify membership in the active tenant (`:37-48`).
- Watch for: the missing-cookie fallback is the compliance manager (`:13`, `:18`), and an unknown profile id throws `401` (`:26-28`) — which, in `RootLayout`, breaks every page render because the layout has no try/catch.
- **Exercise — Goal:** confirm who skips the membership check. **Check:** `:42` exempts only `user.platformRole === "PLATFORM_ADMIN"`; everyone else without a membership gets `403 MISSING_MEMBERSHIP`.

## src/lib/auth/permissions.ts
- What it does: Declares eleven permissions (`:11-23`), maps org roles (`:27-62`) and platform roles (`:64-67`) to them, and enforces them (`hasPermission()` `:69-79`, `requirePermission()` `:81-91`).
- What calls it: `src/services/policy-service.ts`, `acknowledgment-service.ts`, `exception-service.ts`, `report-service.ts`. `dashboard-service.ts` does not call it at all.
- What it calls: `src/lib/errors/app-error.ts`.
- What would break or become insecure if this file were wrong: Unauthorized viewers could create policies or review exceptions.
- What a junior engineer would likely miswrite here: Comparing roles directly in services instead of using a shared permission layer — which this codebase still does for read scope (`membership?.role === "EMPLOYEE"`).
- Watch for: `session:switch` is declared but never enforced; `PLATFORM_ADMIN` gets every permission by spreading the array (`:65`).
- **Exercise — Goal:** compare the two manager roles. **Check:** `ORG_OWNER` (`:28-37`) and `COMPLIANCE_MANAGER` (`:38-47`) hold identical lists.

## src/lib/http/api.ts
- What it does: `parseJson()` (`:12-14`), `jsonOk()` / `jsonCreated()` (`:16-22`), and `handleRouteError()` (`:24-48`).
- What calls it: Every route under `src/app/api`.
- What it calls: `NextResponse` and `AppError`.
- What would break or become insecure if this file were wrong: Status codes would become inconsistent and internal errors could leak to clients.
- What a junior engineer would likely miswrite here: Returning `error.message` for unknown errors (this file correctly returns a generic message and logs with `console.error` at `:38`).
- Watch for: no branch for `ZodError` and no catch around `request.json()`, so both validation failures and malformed JSON become 500.
- **Exercise — Goal:** add a 400 branch. **Check:** your change adds `if (error instanceof ZodError)` before the generic branch and returns `400` with `error.flatten()` as `details`.

## src/services/policy-service.ts
- What it does: Lists policies for the viewer (`:55-116`), creates a policy with its first version (`:118-159`), and publishes versions with acknowledgment fan-out (`:161-226`).
- What calls it: `src/app/api/policies/route.ts`, `src/app/api/policies/[policyId]/versions/route.ts`, `src/services/report-service.ts`, `src/services/dashboard-service.ts`, and `src/tests/auth-permissions.test.ts` / `data-isolation.test.ts`.
- What it calls: `src/lib/auth/permissions.ts`, `src/repositories/policy-repository.ts`, `src/repositories/acknowledgment-repository.ts`, `src/repositories/audit-log-repository.ts`, `src/lib/utils/date.ts`, and `getMockDb()` directly.
- What would break or become insecure if this file were wrong: Version history, assignment fan-out, and authoring permissions would drift or leak.
- What a junior engineer would likely miswrite here: Publishing a version without archiving the old one or creating new acknowledgment records.
- Watch for: `createPolicyWithInitialVersion()` requires a membership (`:124-126`), so a platform admin with `policy:create` still gets `403 POLICY_OWNER_REQUIRED`; previous-version acknowledgments are never closed; `dueAt` is `effectiveAt + ackWindowDays` (`:205`), not publish time + window.
- **Exercise — Goal:** predict the version number after two publishes of a new policy. **Check:** `:174-177` takes the max existing `versionNumber` + 1, and `createPolicyWithInitialVersion()` publishes version 1 itself (`:141`), so two further publishes give version 3.

## src/services/acknowledgment-service.ts
- What it does: Lists acknowledgments for the viewer (`:21-51`) and performs the self-acknowledgment (`:53-89`).
- What calls it: `src/app/api/acknowledgments/[acknowledgmentId]/route.ts`, `dashboard-service.ts`, `report-service.ts`.
- What it calls: `permissions.ts`, `acknowledgment-repository.ts`, `audit-log-repository.ts`, `policy-repository.ts`.
- What would break or become insecure if this file were wrong: Any user could acknowledge someone else's obligation.
- What a junior engineer would likely miswrite here: Dropping the ownership check at `:65-67` because the permission check already passed.
- Watch for: acknowledging while an exception is pending is allowed, and that exception then becomes unreviewable (`exception-service.ts:167-171`).
- **Exercise — Goal:** order the three guards. **Check:** permission (`:58`) → existence in tenant (`:60-63`, 404) → ownership (`:65-67`, 403) → not exempted (`:69-71`, 409).

## src/services/exception-service.ts
- What it does: Lists exceptions (`:63-70`), creates employee requests (`:72-122`), reviews them with a `PENDING`-only guard (`:124-176`), and counts pending ones (`:178-180`).
- What calls it: `src/app/api/exceptions/route.ts`, `src/app/api/exceptions/[exceptionId]/decision/route.ts`, `dashboard-service.ts`, `report-service.ts`, and `src/tests/exception-state-transition.test.ts`.
- What it calls: `permissions.ts`, `exception-repository.ts`, `acknowledgment-repository.ts`, `audit-log-repository.ts`, `policy-repository.ts`.
- What would break or become insecure if this file were wrong: Employees could request exceptions for other users, or reviewers could rewrite decided history.
- What a junior engineer would likely miswrite here: Treating review as a plain status update without the guard at `:136-142`.
- Watch for: one exception per acknowledgment forever (`:91-93`), so a rejected request can never be re-submitted; review refuses unless the acknowledgment is still `PENDING`/`OVERDUE` (`:167-171`).
- **Exercise — Goal:** confirm what rejection changes. **Check:** only the exception row (`:147-152`) and an audit entry (`:165-172`); the acknowledgment update at `:159-163` runs for `APPROVED` only.

## src/repositories/policy-repository.ts
- What it does: Tenant-scoped reads and writes for policies and policy versions, plus `listMembershipsByRoles()` (`:105-110`) used for fan-out.
- What calls it: `policy-service.ts`, `report-service.ts`, `acknowledgment-service.ts`, `exception-service.ts`.
- What it calls: `src/lib/mock/mock-db.ts`.
- What would break or become insecure if this file were wrong: A single missing tenant filter would leak another tenant's policies or versions.
- What a junior engineer would likely miswrite here: Looking up by `policyId` only and assuming ids are globally safe.
- Watch for: `archiveCurrentPolicyVersion()` silently does nothing when the version is not found (`:100-102`); writes mutate shared objects in place; rollback comes only from the service-level `withMockTransaction()`.
- **Exercise — Goal:** confirm every lookup is tenant-scoped. **Check:** each `find`/`filter` predicate in the file compares `tenantId` first (`:14`, `:20`, `:25`, `:30`, `:36`, `:95`, `:108`).

## src/services/report-service.ts
- What it does: Builds the compliance report (`:19-84`).
- What calls it: `src/app/api/reports/compliance/route.ts`.
- What it calls: the policy, acknowledgment and exception repositories and services, and `session-service.ts`.
- What would break or become insecure if this file were wrong: Completion metrics, overdue counts, and pending-exception views would be misleading or cross-tenant.
- What a junior engineer would likely miswrite here: Computing business metrics in the UI.
- Watch for: the service returns `profiles: []` (`:68`) and the route overwrites it with `listSessionProfiles()`; `byPolicy` uses the viewer-filtered policy list while the overview counts use unfiltered tenant lists.
- **Exercise — Goal:** find what the overdue toggle changes. **Check:** `includeOverdueOnly` only selects which list goes into `overdueAcknowledgments` (`:57-58`, `:81`); the overview numbers are computed before and do not depend on it.

## src/app/api/session/route.ts
- What it does: Reads the session payload (`GET`, `:15-21`) and switches persona by writing the cookie (`POST`, `:23-45`).
- What calls it: `src/components/layout/session-switcher.tsx:32-36`.
- What it calls: `resolveSessionContext()`, `switchSessionSchema`, `getSessionPayload()`.
- What would break or become insecure if this file were wrong: Viewers could end up in a broken or wrong tenant context.
- What a junior engineer would likely miswrite here: Writing the cookie before validating the profile (this route validates first, at `:26`).
- Watch for: the `catch` block (`:36-43`) resets the cookie to the compliance-manager default on any error, so a failed switch escalates privileges.
- **Exercise — Goal:** fix the escalation. **Check:** your change removes the `cookieStore.set` from the `catch` block, leaving the previous cookie in place.

## src/components/layout/session-switcher.tsx
- What it does: Posts the new profile id, then clears the React Query cache and refreshes the router (`:28-50`).
- What calls it: `src/components/layout/app-shell.tsx`.
- What it calls: `/api/session`, `queryClient.clear()`, `router.refresh()`.
- What would break or become insecure if this file were wrong: The UI could show one tenant's cached data under another tenant's header.
- What a junior engineer would likely miswrite here: Updating the cookie and assuming that alone updates client state.
- Watch for: no error handling — the select shows the new value even when the switch failed (`:60-61`).
- **Exercise — Goal:** make failure visible. **Check:** your change catches the error in `switchProfile()`, resets `value` to `currentProfileId`, and still calls `queryClient.clear()` plus `router.refresh()`, because the server may have changed the cookie anyway.
