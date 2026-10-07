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

**Details worth knowing (checked):**

- The button only renders when `viewer.orgRole === "EMPLOYEE"` and the status is not `ACKNOWLEDGED` or `EXEMPTED` (`dashboard-screen.tsx:116`). The note it sends is the fixed string `"Completed from dashboard"` (`dashboard-screen.tsx:122`).
- The server enforces the "not already acknowledged" rule idempotently: a direct API call on an `ACKNOWLEDGED` record returns it unchanged without a second audit entry (`acknowledgment-service.ts:79`).
- The note is stored only in the audit entry's `details` (`acknowledgment-service.ts:92`), not on the acknowledgment.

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

**Correction (order of steps 3-5):** step 4 happens first. The route calls `getSessionContext()` on line 19, then reads `policyId` on line 20, then parses the body on line 21.

**Details worth knowing (checked):**

- The form always sends `requiredRoles: ["EMPLOYEE", "COMPLIANCE_MANAGER"]` (`policies-screen.tsx:154`), whatever the old version targeted. By reading (probe P8): publishing Code of Conduct v3 this way drops Olivia (owner) from the assignees, because `listMembershipsByRoles()` only returns memberships whose role is in the submitted list.
- Old acknowledgments for v2 stay `PENDING` next to the new v3 ones (by reading; probe P8).
- "Affected caches" in step 10 means `policies`, `dashboard`, `exceptions` and `compliance-report` (`use-policies.ts:58-63`).

## Flow: Employee is rejected when trying to create a policy
1. `src/components/policies/policies-screen.tsx` — if the UI were bypassed and an employee still posted the form, the request would hit the same route.
2. `src/hooks/use-policies.ts` — `useCreatePolicy()` sends `POST /api/policies`.
3. `src/app/api/policies/route.ts` — route handler parses `createPolicySchema` and calls `createPolicyWithInitialVersion()`.
4. `src/lib/auth/session.ts` — `getSessionContext()` resolves an employee viewer.
5. `src/lib/validation/policy-schemas.ts` — `createPolicySchema.parse()` accepts the body shape.
6. `src/services/policy-service.ts` — `createPolicyWithInitialVersion()` calls `requirePermission(session, "policy:create")`.
7. `src/lib/auth/permissions.ts` — `requirePermission()` throws `AppError(403, "FORBIDDEN", ...)` because `EMPLOYEE` is not mapped to `policy:create`.
8. `src/lib/http/api.ts` — `handleRouteError()` converts the exception to a `403` JSON response.

**Correction (order):** step 4 runs before step 3's parse (`src/app/api/policies/route.ts:29-30`).

**Clarification (step 1):** the form is hidden from employees by `canAuthor` (`policies-screen.tsx:40-43`), so this flow is only reachable with a direct HTTP call. The repo test `auth-permissions.test.ts` covers steps 6-7 only; nothing tests steps 3 or 8.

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

**Details worth knowing:**

- The decision note comes from a per-exception textarea. If the reviewer never typed, the UI sends a default note (`exceptions-screen.tsx:124-126` and `:139-141`). The fallback uses `??`, so if the reviewer typed and then cleared the box, the value is `""`, not `undefined`, and the empty string is sent. `decisionNote` must be 8-240 chars (`exception-schemas.ts:18`), so the request fails, and because `ZodError` is not mapped, the reviewer sees a 500 (by reading).
- Approve and reject differ only in step 8. Probes P2 and P3 pin both.

## Flow: Persona switch updates auth context and client caches
1. `src/components/layout/session-switcher.tsx` — select change calls `switchProfile()`.
2. `src/app/api/session/route.ts` — `POST` parses `switchSessionSchema`, validates the profile through `resolveSessionContext()`, and sets the cookie.
3. `src/lib/auth/session.ts` — `resolveSessionContext()` ensures the selected profile still maps to a valid tenant-aware viewer.
4. `src/components/layout/session-switcher.tsx` — `queryClient.clear()` removes stale tenant/user caches, then `router.refresh()` re-renders the shell under the new viewer.

**Missing branch (by reading):** when step 2 fails, the route's `catch` block sets the cookie to `profile-acme-compliance` before returning the error (`src/app/api/session/route.ts:36-43`; probes R1 and R2). On the client, `switchProfile()` throws at `session-switcher.tsx:38-40`, skips step 4, and the `void` call at `:61` leaves the rejection unhandled. The select already shows the new value (`setValue` ran first at `:60`), the header still shows the old viewer, and the server now treats you as the compliance manager. Three different "current users" at once.

## More flows

### Flow: Employee requests an exception from the UI

1. `src/components/exceptions/exceptions-screen.tsx:43` — the request form renders only for `viewer.orgRole === "EMPLOYEE"`.
2. `exceptions-screen.tsx:60-67` — the dropdown lists `dashboard.data.myAcknowledgments` with status `PENDING` or `OVERDUE`. That list comes from the dashboard query, not from the exceptions query.
3. `exceptions-screen.tsx:49-57` — on submit, `requestException.mutate({ acknowledgmentId, reason, businessJustification })`, then `event.currentTarget.reset()` runs immediately, before the server answers.
4. `src/hooks/use-exceptions.ts:22-44` — `POST /api/exceptions`; on success invalidates `exceptions`, `dashboard`, `policies`, `compliance-report`.
5. `src/app/api/exceptions/route.ts:27-35` — session, then `createExceptionRequestSchema.parse()`.
6. `src/services/exception-service.ts:74-135` — permission, tenant lookup, owner check, duplicate check, create, link, audit.

Things that go wrong here (by reading unless marked):

- The dashboard list is cut to six items (`src/services/dashboard-service.ts:35`), sorted by due date. An employee with seven or more acknowledgments cannot pick the later ones in this form.
- The list still offers `ack-erin-security-v1`, which already has an exception. Choosing it gives `409 EXCEPTION_EXISTS` (by reading; probe P3 for the post-rejection case; the seed case is the same check).
- A reason under 5 characters or a justification under 20 fails zod and shows as a 500.
- The form is cleared even when the request fails, so the employee loses what they typed.

### Flow: First visit with no cookie

1. Browser requests `/`. `src/app/layout.tsx:36` calls `getSessionPayload()`.
2. `src/services/session-service.ts:26` calls `getSessionContext()`.
3. `src/lib/auth/session.ts:18` finds no cookie and uses `DEFAULT_PROFILE_ID`.
4. The header renders "Mara Singh, COMPLIANCE MANAGER, Acme Manufacturing" (`app-shell.tsx:50-56`).
5. No cookie is written. Every later request without a cookie repeats step 3.

Probe P1 in testing-rationale pins this. The visitor can create and publish policies and review exceptions right away.

### Flow: Auditor toggles "Show overdue work only"

1. `src/components/reports/reports-screen.tsx:16-17` — `includeOverdueOnly` state feeds `useComplianceReport()`.
2. `src/hooks/use-compliance-report.ts:15-22` — query key `["compliance-report", includeOverdueOnly]`, URL `?includeOverdueOnly=true` or no query string.
3. `src/app/api/reports/compliance/route.ts:17-19` — zod turns the string into a boolean.
4. `src/services/report-service.ts:57-58` — chooses which list goes into `overdueAcknowledgments`.

Because the flag is part of the key, both versions are cached separately and toggling back is instant for 15 seconds (`staleTime: 15_000` in `src/components/providers/app-providers.tsx:19`). Expected from the seed (probe P7): 5 rows with the box unchecked, 1 row checked. The overview tiles do not change with the toggle; only the list does. The tile labelled "Published Versions" (`reports-screen.tsx:51`) correctly describes `publishedPolicies`, which counts versions.

### Flow: Employee opens the Reports page

1. `reports-screen.tsx` calls `GET /api/reports/compliance`.
2. `report-service.ts:23` throws `403 FORBIDDEN` (by reading; probe P7).
3. `fetchJson()` throws `Error(body.error.message)` (`src/hooks/api-client.ts:19-23`).
4. The screen shows the message, for example "Viewer Erin Lopez does not have permission report:read." (`permissions.ts:86`, `reports-screen.tsx:26`).

The nav link is shown to everyone (`app-shell.tsx:14-19`), so this is the normal experience for employees.

## Cache keys and who invalidates them

| Query key | Fetched by | Invalidated by |
| --- | --- | --- |
| `["dashboard"]` | `use-dashboard.ts:17` | acknowledge, request exception, review exception, create policy, publish version |
| `["policies"]` | `use-policies.ts:18` | all five mutations |
| `["exceptions"]` | `use-exceptions.ts:17` | acknowledge, request, review, publish (not create policy) |
| `["compliance-report", bool]` | `use-compliance-report.ts:19` | all five mutations (prefix match on `["compliance-report"]`) |
| everything | | `queryClient.clear()` after a successful persona switch (`session-switcher.tsx:42`) |

`useCreatePolicy()` does not invalidate `exceptions` (`use-policies.ts:32-38`). That is fine: creating a policy cannot change any exception.

## Exercises

1. **Question:** Erin acknowledges `ack-erin-code-conduct-v2` from the dashboard. Which four query keys are invalidated, and which audit action is written? **Answer:** `dashboard`, `policies`, `exceptions`, `compliance-report`; `acknowledgment.completed`.
2. **Question:** Mara switches to "Felix Shah · Employee · Globex" and the request succeeds. What clears the Acme data out of the browser? **Answer:** `queryClient.clear()` in `session-switcher.tsx:42`, then `router.refresh()` re-runs `RootLayout`.
3. **Question:** A reviewer types "ok" as the decision note and clicks Approve. What status comes back? **Answer:** 500, because `decisionNote` needs at least 8 characters and the `ZodError` is not mapped to 400.
