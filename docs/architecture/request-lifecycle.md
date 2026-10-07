# Request Lifecycle

Request: Employee acknowledges a policy from the dashboard
1. `src/app/api/acknowledgments/[acknowledgmentId]/route.ts` — reads the route param, parses the JSON body with `acknowledgePolicySchema`, and resolves the active session with `getSessionContext()`.
   **Correction (order):** the handler resolves the session first (`route.ts:19`), then awaits the params (`route.ts:20`), then parses the body (`route.ts:21`). The order matters: a request with a bad cookie *and* a bad body gets `401`, not a validation error.
2. `src/lib/auth/session.ts` — `getSessionContext()` converts the demo session cookie into `{ profile, tenant, user, membership }`.
3. `src/lib/validation/acknowledgment-schemas.ts` — `acknowledgePolicySchema.parse()` validates the optional note.
4. `src/services/acknowledgment-service.ts` — `acknowledgePolicy()` checks `acknowledgment:acknowledge:self`, verifies the record belongs to the current user, and enforces the exempted-record guard.
5. `src/repositories/acknowledgment-repository.ts` — `findAcknowledgmentById()` and `updateAcknowledgment()` read and mutate the tenant-scoped acknowledgment.
6. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `acknowledgment.completed`.
7. Returns `200` with the updated acknowledgment record.

Request: Compliance manager publishes a new policy version
1. `src/app/api/policies/[policyId]/versions/route.ts` — resolves the route param, parses the body with `publishPolicyVersionSchema`, and calls `publishPolicyVersion()`.
   **Correction (order):** session first (`route.ts:19`), then params (`route.ts:20`), then body (`route.ts:21`). Step 2 below happens before the param is read, not after.
2. `src/lib/auth/session.ts` — `getSessionContext()` resolves the tenant-aware viewer.
3. `src/lib/validation/policy-schemas.ts` — `publishPolicyVersionSchema.parse()` validates change summary, body, target roles, deadline window, and effective date.
4. `src/services/policy-service.ts` — `publishPolicyVersion()` checks `policy:publish`, computes the next version number, archives the current version, and decides which memberships receive new acknowledgments.
5. `src/repositories/policy-repository.ts` — `findPolicyById()`, `listVersionsForPolicy()`, `archiveCurrentPolicyVersion()`, `createPolicyVersion()`, `updatePolicyCurrentVersion()`, and `listMembershipsByRoles()` perform tenant-scoped reads and writes.
6. `src/repositories/acknowledgment-repository.ts` — `createAcknowledgment()` fan-outs one obligation per targeted membership.
7. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `policy.version.published`.
8. Returns `201` with the new version record.

Request: Employee requests a policy exception
1. `src/app/api/exceptions/route.ts` — parses `createExceptionRequestSchema` and resolves session.
   **Correction (order):** session first (`route.ts:29`), then body parse (`route.ts:30`).
2. `src/lib/auth/session.ts` — `getSessionContext()` resolves the active tenant and viewer.
3. `src/lib/validation/exception-schemas.ts` — `createExceptionRequestSchema.parse()` validates the acknowledgment reference, reason, and business justification.
4. `src/services/exception-service.ts` — `requestException()` checks `exception:request:self`, verifies the acknowledgment belongs to the current user, and rejects duplicate requests on the same acknowledgment.
5. `src/repositories/acknowledgment-repository.ts` — `findAcknowledgmentById()` confirms the acknowledgment exists in the active tenant and `updateAcknowledgment()` stores the linked exception ID.
6. `src/repositories/exception-repository.ts` — `findExceptionByAcknowledgment()` prevents duplicates and `createExceptionRequest()` persists the pending request.
7. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `exception.requested`.
8. Returns `201` with the created exception request.

**Clarification (steps 5 and 6):** the real call order inside `requestException()` is: `findAcknowledgmentById()` (`exception-service.ts:87`), the owner check, `findExceptionByAcknowledgment()` (`:91`), `createExceptionRequest()` (`:95`), then `updateAcknowledgment()` (`:108`), then the audit entry (`:112`). The exception is created before the acknowledgment link is stored. Also note that "duplicate" means *any* earlier request, including a rejected one; see [domain-model.md Finding 3](domain-model.md#findings).

Request: Employee tries to create a policy and is rejected
1. `src/app/api/policies/route.ts` — parses the body and resolves the session.
   **Correction (order):** session first (`route.ts:29`), then body (`route.ts:30`).
2. `src/lib/auth/session.ts` — `getSessionContext()` resolves the employee viewer.
3. `src/lib/validation/policy-schemas.ts` — `createPolicySchema.parse()` accepts the shape, so the request continues to business rules.
4. `src/services/policy-service.ts` — `createPolicyWithInitialVersion()` calls `requirePermission(session, "policy:create")`.
5. `src/lib/auth/permissions.ts` — `requirePermission()` throws `AppError(403, "FORBIDDEN", ...)` because `EMPLOYEE` is not mapped to `policy:create`.
6. `src/lib/http/api.ts` — `handleRouteError()` turns the `AppError` into a `403` JSON response.
7. Returns `403` with `{ error: { code: "FORBIDDEN", ... } }`.

**Note on step 3:** validation runs before the permission check. If the employee's body is *invalid*, the employee gets the validation error (currently a 500, see below), not 403. A client cannot learn its permissions from a malformed request, but it does mean the error a forbidden caller sees depends on how well-formed their payload is.

## The shared skeleton

Every handler in `src/app/api/**/route.ts` has the same shape. This is the policies `POST` (`src/app/api/policies/route.ts:27-36`):

```ts
export async function POST(request: Request) {
  try {
    const session = await getSessionContext();                     // 401 / 403 / 500 from session.ts
    const input = createPolicySchema.parse(await parseJson(request)); // ZodError or SyntaxError
    const result = createPolicyWithInitialVersion(session, input);  // AppError from the service
    return jsonCreated(result);                                     // 201
  } catch (error) {
    return handleRouteError(error);                                 // AppError -> its status; else 500
  }
}
```

The services are synchronous. Only `getSessionContext()`, `context.params` and `request.json()` are awaited. That is why the mock store cannot see interleaved writes (see [auth-and-permissions.md Finding 6](auth-and-permissions.md#findings)).

## Inside `handleRouteError()`

`src/lib/http/api.ts:24-48`:

| Thrown | Branch | Status | Body |
| --- | --- | --- | --- |
| `AppError` | `error instanceof AppError` (`api.ts:25`) | `error.statusCode` | `{ error: { code, message, details } }` |
| `ZodError` (any `schema.parse()` failure) | fallthrough | 500 | `{ error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred." } }` |
| `SyntaxError` from `request.json()` | fallthrough | 500 | same |
| plain `Error` from a repository update (`acknowledgment-repository.ts:57`, `exception-repository.ts:64`, `policy-repository.ts:61`) | fallthrough | 500 | same |

The fallthrough also calls `console.error(error)` (`api.ts:38`), so the details only reach the server log. Probes P13 and R2 in [testing-rationale.md](../learning/testing-rationale.md#probes-and-expected-results) describe tests that would pin this 500 path.

The repository `throw new Error(...)` lines are effectively unreachable today. Each update is preceded by a successful find in the same synchronous call.

## More requests, traced

### Request: a reviewer approves an exception

`POST /api/exceptions/exception-erin-security/decision` with `{"decision":"APPROVED","decisionNote":"Token delayed."}` as Olivia (owner).

1. `src/app/api/exceptions/[exceptionId]/decision/route.ts:19` — `getSessionContext()` gives Olivia in Acme with `ORG_OWNER`.
2. `route.ts:20-21` — reads `exceptionId`, then `reviewExceptionSchema.parse()` checks `decision` is `APPROVED` or `REJECTED` and `decisionNote` is 8-240 chars (`src/lib/validation/exception-schemas.ts:16-19`).
3. `src/services/exception-service.ts:142` — `requirePermission(session, "exception:review")` passes.
4. `exception-service.ts:143-144` — the service parses the input again with `reviewExceptionSchema` and opens `withMockTransaction()` (`src/lib/mock/mock-db.ts:83-97`), which works on a `structuredClone` of the store and restores the original if anything throws.
5. `exception-service.ts:147-150` — `findExceptionById()` finds it in Acme. Another tenant would get `404 EXCEPTION_NOT_FOUND`.
6. `exception-service.ts:152-158` — status is `PENDING`, so the guard passes. Otherwise `409 INVALID_EXCEPTION_TRANSITION`.
7. `exception-service.ts:160-171` — before any write, loads the linked acknowledgment and checks that it matches the exception (policy, version, requester, back-link), otherwise `409 EXCEPTION_LINK_INVALID`; then checks that the version is the current published one and the acknowledgment is still `PENDING` or `OVERDUE`, otherwise `409 EXCEPTION_NOT_ELIGIBLE`.
8. `exception-service.ts:176-181` — `updateExceptionRequest()` sets `status`, `reviewerUserId`, `decisionNote`, `reviewedAt`.
9. `exception-service.ts:184-188` — on approval only, sets the acknowledgment to `EXEMPTED`; then `:190-197` writes the audit entry `exception.approved`.
10. Returns `200` with the updated exception record.

Expected from reading the code and seed data (probe P2): exception `APPROVED`, reviewer `user-olivia`, acknowledgment `EXEMPTED`, last audit action `exception.approved`.

Order: every check (steps 5-7) runs before the first write (step 8), and the whole callback runs inside `withMockTransaction()`, so a throw from the audit write restores the previous store (`src/tests/workflow-atomicity.test.ts:66-74`). With a real database the same shape needs a real transaction; the clone-and-swap works only because every service call is synchronous and in one process.

### Request: a reviewer rejects an exception

Same route, `"decision":"REJECTED"`. Steps 1-7 are the same. Step 8 is skipped, so the acknowledgment keeps its status (`OVERDUE` for Erin) and keeps `exceptionId`. The audit action is `exception.rejected`. Probe P3 in testing-rationale pins this. A follow-up `POST /api/exceptions` for the same acknowledgment gets `409 EXCEPTION_EXISTS`.

### Request: an auditor loads the compliance report

`GET /api/reports/compliance` as Aaron.

1. `src/app/api/reports/compliance/route.ts:15` — session (Aaron, `AUDITOR`).
2. `route.ts:16-19` — `complianceReportQuerySchema.parse()` turns `includeOverdueOnly` into a boolean. Missing gives `false`; any value other than `"true"`/`"false"` is a `ZodError` (500).
3. `src/services/report-service.ts:23` — `requirePermission(session, "report:read")`.
4. `report-service.ts:25-28` — four tenant-scoped repository reads.
5. `report-service.ts:29` — `listPoliciesForViewer()` runs and checks `policy:read` a second time.
6. `report-service.ts:30-36` — viewer-scoped acknowledgments and pending exceptions.
7. `report-service.ts:38-55` — `byPolicy` rows for visible policies with a current version.
8. `report-service.ts:66-83` — builds the response with `profiles: []`.
9. `route.ts:20-23` — spreads the report and replaces `profiles` with `listSessionProfiles()`.
10. Returns `200`.

Expected from reading the code and seed data (probe P7): `totalPolicies` 2, `publishedPolicies` 2, `acknowledgmentCompletionRate` 60, `overdueAcknowledgments` count 1, `pendingExceptions` 1. Erin (employee) gets `403 FORBIDDEN` at step 3.

### Request: the dashboard loads

`GET /api/dashboard` (`src/app/api/dashboard/route.ts:12-19`) calls `getDashboard()` (`src/services/dashboard-service.ts:19-45`), which calls, in order:

| Call | Scope | Gate |
| --- | --- | --- |
| `listPoliciesForViewer(session)` | viewer | `policy:read` |
| `listAcknowledgmentsForViewer(session)` | employee: own; others: tenant | `acknowledgment:read:self` / `acknowledgment:read:tenant` (`acknowledgment-service.ts:24`) |
| `listAuditLogsByTenant(tenantId).slice(0, 6)` | tenant | `audit:read`, else `[]` (`dashboard-service.ts:22`) |
| `countPendingExceptions(session)` | employee: own; others: tenant | `policy:read` (`exception-service.ts:204-209`) |
| `listSessionProfiles()` | **all tenants** | none |

The last row means every viewer receives all seven profiles, including the other tenant's labels such as "Grace Kim · Compliance Manager · Globex" (`seed-data.ts:83-88`). That is required for the switcher to work, and it is also a cross-tenant disclosure of names and roles. Probe P9 (`profiles.length === 7` for Erin) in testing-rationale pins this.

### Request: switching persona

See [auth-and-permissions.md, "The session switch"](auth-and-permissions.md#the-session-switch-start-to-finish). In short: body parse, `resolveSessionContext(profileId)`, set cookie, return the new viewer. On any error the cookie is reset to the compliance-manager default before the error is returned (by reading; probes R1 and R2).

### Request: any page load (server render)

`src/app/layout.tsx:36` calls `getSessionPayload()` (`src/services/session-service.ts:25-31`) on every render, outside any try/catch. If the cookie holds an unknown profile id, `resolveSessionContext()` throws `AppError(401)` and the whole page fails to render, not just one API call. Because the session switcher validates before setting the cookie, this only happens when the cookie is edited by hand or the seed changes under an old cookie. By reading.

## Status code cheat sheet

| Status | Codes | Source |
| --- | --- | --- |
| 200 | | `jsonOk()` (`api.ts:16-18`) |
| 201 | | `jsonCreated()` (`api.ts:20-22`), used by policy create, version publish, exception request |
| 401 | `INVALID_SESSION` | `session.ts:27` |
| 403 | `FORBIDDEN`, `MISSING_MEMBERSHIP`, `POLICY_OWNER_REQUIRED`, `ACKNOWLEDGMENT_FORBIDDEN`, `EXCEPTION_FORBIDDEN` | `permissions.ts:83`, `session.ts:43`, `policy-service.ts:130`, `acknowledgment-service.ts:72`, `exception-service.ts:93` |
| 404 | `POLICY_NOT_FOUND`, `ACKNOWLEDGMENT_NOT_FOUND`, `EXCEPTION_NOT_FOUND` | `policy-service.ts:179`, `acknowledgment-service.ts:68`, `exception-service.ts:89,133` |
| 409 | `DUPLICATE_POLICY_KEY`, `ACKNOWLEDGMENT_EXEMPTED`, `EXCEPTION_EXISTS`, `INVALID_EXCEPTION_TRANSITION` | `policy-service.ts:134`, `acknowledgment-service.ts:76`, `exception-service.ts:104,137` |
| 500 | `CORRUPT_SESSION`, `INTERNAL_SERVER_ERROR` (including `ZodError` and a `RangeError` from `addDays()`, `src/lib/utils/date.ts:10-11`) | `session.ts:34`, `api.ts:39-47` |

There is no 400 anywhere in the code base.

## Debugging scenarios

| Symptom | Cause | Where to look |
| --- | --- | --- |
| Any form shows "An unexpected error occurred." | A `ZodError` or bad JSON became a 500 | `src/lib/http/api.ts:38-47`; the server console has the real error |
| Submitting the create or publish form with an empty "Effective at" does nothing visible | The submit handler builds `new Date("").toISOString()`, which throws `RangeError` in the browser, so `mutate()` is never called and no request is sent. The inputs have no `required` attribute. | `src/components/policies/policies-screen.tsx:64,156` |
| A new version was published but the employee's old obligation is still listed | Old acknowledgments are never closed | `policy-service.ts:192-221` |
| An approved exception shows `EXEMPTED` but `acknowledgedAt` is set | The employee acknowledged before approval | `exception-service.ts:184-188` |
| `GET /api/reports/compliance?includeOverdueOnly=1` returns 500 | Only `"true"` / `"false"` are accepted | `src/lib/validation/report-schemas.ts:11-14` |

The second row is by reading of `policies-screen.tsx`; `new Date("")` is an Invalid Date, and `toISOString()` on an Invalid Date throws `RangeError` per the ECMAScript spec. The form was not exercised in a browser.
