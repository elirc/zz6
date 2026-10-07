# Auth And Permissions

Session flow:

- Session resolution starts in `src/lib/auth/session.ts`.
  `getSessionContext()` reads the `compliance_portal_demo_session` cookie and calls `resolveSessionContext()`.
- `resolveSessionContext()` in `src/lib/auth/session.ts` finds the selected `SessionProfile`, active `Tenant`, `User`, and optional `Membership`.
- Non-platform viewers are rejected inside `resolveSessionContext()` if they do not have a membership in the active tenant. That is the first tenant-isolation checkpoint.
- Route handlers call `getSessionContext()` directly before doing anything else. Examples:
  `src/app/api/policies/route.ts`
  `src/app/api/exceptions/route.ts`
  `src/app/api/reports/compliance/route.ts`

**Correction:** this is true for seven of the eight route files, but not for `POST /api/session`. That handler never resolves the current session. It parses the body, calls `resolveSessionContext()` on the *requested* profile id, and sets the cookie (`src/app/api/session/route.ts:23-35`). Anyone can switch to any profile, including the platform admin.

**Important missing detail:** when the cookie is absent, `getSessionContext()` does not fail. It falls back to `DEFAULT_PROFILE_ID = "profile-acme-compliance"` (`src/lib/auth/session.ts:13,18`), which is Mara Singh, an Acme `COMPLIANCE_MANAGER`. A request with no cookie therefore runs with authoring and review rights. See [Finding 1](#findings).

RBAC enforcement:

- The permission vocabulary is centralized in `src/lib/auth/permissions.ts`.
  `permissions` defines the allowed actions.
  `orgRolePermissions` maps org roles to allowed actions.
  `platformRolePermissions` grants `PLATFORM_ADMIN` a platform override.
- `hasPermission()` in `src/lib/auth/permissions.ts` first checks platform permissions, then falls back to the active tenant membership role.
- `requirePermission()` in `src/lib/auth/permissions.ts` throws `AppError(403, "FORBIDDEN", ...)` before the service performs the mutation.

Where authorization actually fires:

- Policy creation and publication are gated in `src/services/policy-service.ts`.
  `createPolicyWithInitialVersion()` calls `requirePermission(session, "policy:create")`.
  `publishPolicyVersion()` calls `requirePermission(session, "policy:publish")`.
- Self-service acknowledgment is gated in `src/services/acknowledgment-service.ts`.
  `acknowledgePolicy()` calls `requirePermission(session, "acknowledgment:acknowledge:self")` and then checks `acknowledgment.userId === session.user.id`.
- Exception requests and reviews are gated in `src/services/exception-service.ts`.
  `requestException()` calls `requirePermission(session, "exception:request:self")` and checks acknowledgment ownership.
  `reviewException()` calls `requirePermission(session, "exception:review")`.
- Reporting is gated in `src/services/report-service.ts`.
  `getComplianceReport()` calls `requirePermission(session, "report:read")`.

**Missing from the list above:** `listPoliciesForViewer()` calls `requirePermission(session, "policy:read")` (`src/services/policy-service.ts:57`). Because the dashboard and the report both call `listPoliciesForViewer()`, `policy:read` is the only gate on `GET /api/dashboard`.

Multi-tenancy:

- Multi-tenancy is first-class in this codebase.
- Tenant context is resolved in `src/lib/auth/session.ts` and then passed through every service call as `session.tenant.id`.
- Tenant scoping lives in repository functions, not scattered across UI files. Examples:
  `listPoliciesByTenant()` in `src/repositories/policy-repository.ts`
  `listAcknowledgmentsByTenant()` in `src/repositories/acknowledgment-repository.ts`
  `listExceptionsByTenant()` in `src/repositories/exception-repository.ts`
  `listAuditLogsByTenant()` in `src/repositories/audit-log-repository.ts`
- Each repository includes inline comments explaining why the tenant filter exists, because this is the line that prevents cross-customer data leaks in a real SaaS product.

Role boundaries in this project:

- `PLATFORM_ADMIN`
  Platform override across tenants. Can switch personas, read reports, publish policy versions, and review exceptions.
- `ORG_OWNER`
  Tenant admin. Can create/publish policies, review exceptions, read tenant-wide acknowledgments and reports.
- `COMPLIANCE_MANAGER`
  Operational compliance admin. Same mutation surface as org owner in this learning project, implemented through `orgRolePermissions` in `src/lib/auth/permissions.ts`.
- `EMPLOYEE`
  Can read assigned policies, acknowledge only their own records, and request only their own exceptions.
- `AUDITOR`
  Read-only visibility into policies, acknowledgments, audit logs, and reports. No mutating permissions.

**Corrections to the role list:**

- `PLATFORM_ADMIN` is **not** "across tenants" in practice. A session always has exactly one tenant, taken from the profile (`src/lib/auth/session.ts:30`). The only admin profile in the seed is `profile-platform-acme` (`src/lib/mock/seed-data.ts:47-53`), so the admin can only ever see Acme. The code would allow an admin profile for another tenant, because admins skip the membership check (`session.ts:42`). The admin also **cannot create** a policy: it has `policy:create`, but `createPolicyWithInitialVersion()` then requires a membership and throws `403 POLICY_OWNER_REQUIRED` (`src/services/policy-service.ts:129-131`). It can still publish new versions of existing policies. Probe P10 in testing-rationale pins both.
- "Can switch personas" is not a privilege of any role. `session:switch` is in every role's list, and nothing checks it. Every caller can switch.
- `AUDITOR` read access to audit logs is enforced on the dashboard: `getDashboard()` returns the six newest tenant audit entries only when `hasPermission(session, "audit:read")` is true, otherwise an empty list (`src/services/dashboard-service.ts:22`). `EMPLOYEE` therefore sees no audit feed (`src/tests/workflow-atomicity.test.ts:89-94`).
- `EMPLOYEE` "can read assigned policies" is close but not exact. An employee sees every policy whose *current* version lists `EMPLOYEE` in `requiredRoles` (`policy-service.ts:66-72`). It is a role filter, not a per-user assignment filter.

## The permission matrix

Copied from `src/lib/auth/permissions.ts:27-67`. "Y" means the role is granted the permission.

| Permission | ORG_OWNER | COMPLIANCE_MANAGER | EMPLOYEE | AUDITOR | PLATFORM_ADMIN | Checked where |
| --- | --- | --- | --- | --- | --- | --- |
| `policy:read` | Y | Y | Y | Y | Y | `policy-service.ts:57` |
| `policy:create` | Y | Y | | | Y | `policy-service.ts:124` |
| `policy:publish` | Y | Y | | | Y | `policy-service.ts:172` |
| `acknowledgment:read:self` | | | Y | | Y | `acknowledgment-service.ts:24` |
| `acknowledgment:read:tenant` | Y | Y | | Y | Y | `acknowledgment-service.ts:24` |
| `acknowledgment:acknowledge:self` | | | Y | | Y | `acknowledgment-service.ts:61` |
| `exception:request:self` | | | Y | | Y | `exception-service.ts:82` |
| `exception:review` | Y | Y | | | Y | `exception-service.ts:142` |
| `report:read` | Y | Y | | Y | Y | `report-service.ts:23` |
| `session:switch` | Y | Y | Y | Y | Y | **never** |
| `audit:read` | Y | Y | | Y | Y | `dashboard-service.ts:22` |

`PLATFORM_ADMIN` gets `[...permissions]`, all eleven (`permissions.ts:65`). `NONE` gets nothing (`permissions.ts:66`), so a non-admin user is judged only by its membership role.

Two things the matrix shows that the prose did not:

1. `ORG_OWNER` and `COMPLIANCE_MANAGER` have identical lists (`permissions.ts:28-47`). There is no operation an owner can do that a manager cannot.
2. `ORG_OWNER` has no `exception:request:self` and no `acknowledgment:acknowledge:self`. Yet the seed gives Olivia (owner) an acknowledgment (`seed-data.ts:222-233`), and any version that targets `ORG_OWNER` creates new ones for her (`policy-service.ts:188-221`). An owner can be assigned an obligation she is forbidden to complete. Mara (compliance manager) is in the same position. Checked by reading; the 403 comes from `requirePermission()` at `acknowledgment-service.ts:61`.

## Inside `resolveSessionContext()`

`src/lib/auth/session.ts:22-51`, step by step:

| Step | Line | Condition | Result |
| --- | --- | --- | --- |
| 1 | 24 | Profile id not in `db.sessionProfiles` | `401 INVALID_SESSION` |
| 2 | 30-31 | Look up tenant and user from the profile | |
| 3 | 33 | Tenant or user missing | `500 CORRUPT_SESSION` |
| 4 | 37-40 | Find a membership with matching `tenantId` and `userId`, else `null` | |
| 5 | 42 | No membership and user is not `PLATFORM_ADMIN` | `403 MISSING_MEMBERSHIP` |
| 6 | 50 | Otherwise | `{ profile, tenant, user, membership }` |

With the current seed, steps 3 and 5 cannot fire: every profile points at an existing tenant and user, and every non-admin profile has a membership. They protect against future seed edits.

`getSessionContext()` (`session.ts:15-20`) adds one rule in front: if the cookie is missing, use `DEFAULT_PROFILE_ID`. A cookie with an unknown value is **not** replaced by the default. It reaches step 1 and gives 401 (by reading; probe P1b).

## Inside the error wrapper

All routes end in `handleRouteError()` (`src/lib/http/api.ts:24-48`):

| Thrown value | Response |
| --- | --- |
| `AppError` | `{ error: { code, message, details } }` with `error.statusCode` |
| Anything else (`ZodError`, `SyntaxError` from `request.json()`, plain `Error` from a repository) | `console.error`, then `500 INTERNAL_SERVER_ERROR` with a generic message |

There is no zod branch. `createPolicySchema.parse()` and the other schemas throw `ZodError`, which is not an `AppError`, so a bad payload becomes a 500. `parseJson()` (`api.ts:12-14`) is a bare `await request.json()`, so a malformed body is also a 500. Both cases are by reading; probe P13 in testing-rationale describes the test that would pin them. See [Finding 2](#findings).

## Status codes by route

What a client can get back, from reading each route and service. Nothing here was executed; [testing-rationale.md](../learning/testing-rationale.md#probes-and-expected-results) lists probes that would pin each code.

| Route | 401 | 403 | 404 | 409 | 500 (non-AppError) |
| --- | --- | --- | --- | --- | --- |
| `POST /api/session` | `INVALID_SESSION` for an unknown profile id | `MISSING_MEMBERSHIP` (unreachable with seed) | | | bad JSON, zod failure |
| `GET /api/dashboard` | bad cookie | `FORBIDDEN` if no `policy:read` (no seeded role lacks it) | | | |
| `POST /api/policies` | bad cookie | `FORBIDDEN` (employee, auditor; covered by `src/tests/auth-permissions.test.ts`), `POLICY_OWNER_REQUIRED` (admin) | | `DUPLICATE_POLICY_KEY` | bad JSON, zod failure |
| `POST /api/policies/[id]/versions` | bad cookie | `FORBIDDEN` | `POLICY_NOT_FOUND`, including another tenant's id | | bad JSON, zod failure |
| `POST /api/acknowledgments/[id]` | bad cookie | `FORBIDDEN` (non-employee org roles), `ACKNOWLEDGMENT_FORBIDDEN` (someone else's record) | `ACKNOWLEDGMENT_NOT_FOUND`, including another tenant's id | `ACKNOWLEDGMENT_EXEMPTED` | bad JSON, zod failure |
| `POST /api/exceptions` | bad cookie | `FORBIDDEN`, `EXCEPTION_FORBIDDEN` | `ACKNOWLEDGMENT_NOT_FOUND` | `EXCEPTION_EXISTS` | bad JSON, zod failure |
| `POST /api/exceptions/[id]/decision` | bad cookie | `FORBIDDEN` (employee, auditor) | `EXCEPTION_NOT_FOUND`, including another tenant's id | `INVALID_EXCEPTION_TRANSITION` | bad JSON, zod failure, `ACKNOWLEDGMENT_MISSING` is an `AppError` 500 |
| `GET /api/reports/compliance` | bad cookie | `FORBIDDEN` (employee) | | | invalid `includeOverdueOnly` value (zod) |

Cross-tenant ids always give **404**, never 403. That is good practice: it does not confirm that the id exists somewhere else.

## Ownership checks (the second layer)

A permission says "this role may do X to its own records". The services then check that the record really is the caller's.

| Service | Ownership check | Line |
| --- | --- | --- |
| `acknowledgePolicy()` | `acknowledgment.userId !== session.user.id` gives `403 ACKNOWLEDGMENT_FORBIDDEN` | `acknowledgment-service.ts:71-73` |
| `requestException()` | `acknowledgment.userId !== session.user.id` gives `403 EXCEPTION_FORBIDDEN` | `exception-service.ts:92-101` |
| `reviewException()` | none (any reviewer in the tenant may review any request) | `exception-service.ts:137-202` |
| `publishPolicyVersion()` | none (any publisher may publish any tenant policy, not only ones they own) | `policy-service.ts:167-239` |

`reviewException()` also has no "reviewer is not the requester" rule. With the seeded roles this cannot happen, because no single org role has both `exception:request:self` and `exception:review`. A `PLATFORM_ADMIN` has both permissions, but it never owns an acknowledgment to request against. Admins have no membership, and `listMembershipsByRoles()` only assigns obligations to memberships (`policy-repository.ts:105-110`). By reading.

## Read-side scoping by role

Read functions decide scope by looking at `session.membership?.role === "EMPLOYEE"`, not at permissions.

| Function | EMPLOYEE sees | Everyone else sees | Line |
| --- | --- | --- | --- |
| `listAcknowledgmentsForViewer()` | own acknowledgments | all tenant acknowledgments | `acknowledgment-service.ts:25-28` |
| `listExceptionsForViewer()` | own requests | all tenant requests | `exception-service.ts:66-69` |
| `listPoliciesForViewer()` | policies whose current version targets `EMPLOYEE` | all tenant policies | `policy-service.ts:66-72` |
| `getDashboard()` audit list | six newest tenant entries if `audit:read`, else `[]` | same | `dashboard-service.ts:22` |
| `getDashboard()` `pendingExceptions` | own pending requests (employee) or tenant-wide | same | `dashboard-service.ts:32`, `exception-service.ts:204-209` |

Because `membership` is `null` for a platform admin, `null?.role === "EMPLOYEE"` is false and the admin gets the tenant-wide branch. Probe P10 confirms the admin sees all six acknowledgments after one publish.

In this repository `listAcknowledgmentsForViewer()` first requires `acknowledgment:read:self` for employees and `acknowledgment:read:tenant` for everyone else (`acknowledgment-service.ts:24`), but the list it then returns is still chosen by the hard-coded `EMPLOYEE` check, and `listExceptionsForViewer()` only requires `policy:read` (`exception-service.ts:65`). If a fifth role is ever added, it will still get tenant-wide exception reads by default.

## The session switch, start to finish

`POST /api/session` (`src/app/api/session/route.ts:23-45`):

1. `switchSessionSchema.parse(await parseJson(request))` checks that `profileId` is a non-empty string (`src/lib/validation/session-schemas.ts:10-12`).
2. `resolveSessionContext(input.profileId)` proves the profile resolves. Its return value is thrown away.
3. The cookie is set with `httpOnly: false, sameSite: "lax", path: "/"` (`route.ts:29-33`). No `secure`, no expiry, no signature.
4. The response is `getSessionPayload()`, which reads the cookie again through `cookies()`.
5. **On any error** the `catch` block sets the cookie to `DEFAULT_PROFILE_ID` and then returns the error (`route.ts:36-43`).

Step 5 means a failed switch is not a no-op. An employee who sends a bad profile id, or a malformed body, ends up as the compliance manager. Reading the route gives this table (probes R1 and R2 in testing-rationale describe the tests):

| Before | Request body | Response | Cookie after |
| --- | --- | --- | --- |
| `profile-acme-employee` | `{"profileId":"profile-missing"}` | `401 INVALID_SESSION` | `profile-acme-compliance` |
| `profile-acme-auditor` | `{not json` | `500 INTERNAL_SERVER_ERROR` | `profile-acme-compliance` |

The client in `src/components/layout/session-switcher.tsx:38-40` throws on a non-OK response and does not clear the cache or refresh. So the header still shows the old persona while the next API call runs as the compliance manager.

Since the cookie is not `httpOnly` and not signed, any script on the page, or the user in dev tools, can also set it to `profile-platform-acme` directly. That is expected for a demo switcher. It is the reason the switcher must be removed, not hardened, before real auth is added.

## Findings

Each finding was checked by reading the cited lines; none was executed. Probe ids (P1, R1, ...) point at the tests in [testing-rationale.md](../learning/testing-rationale.md#probes-and-expected-results) that would reproduce them.

### 1. No cookie means compliance manager (headerless-privileged default)

- Evidence: `src/lib/auth/session.ts:13` sets `DEFAULT_PROFILE_ID = "profile-acme-compliance"`; `session.ts:18` uses it when the cookie is missing. The catch block of `src/app/api/session/route.ts:36-43` writes the same default after any failed switch.
- Effect: a cookie-less `POST /api/policies` or `POST /api/exceptions/[id]/decision` runs with `policy:create`, `policy:publish` and `exception:review`. By reading (probes P1, R1, R2).
- Fix sketch: default to the least-privileged profile (an employee) or throw `401` when the cookie is missing. In the catch block, leave the cookie unchanged.

### 2. Bad input gives 500, not 400 (zod and JSON errors)

- Evidence: `handleRouteError()` only maps `AppError` (`src/lib/http/api.ts:25`). `parseJson()` does not catch `SyntaxError` (`api.ts:12-14`). Every route calls `schema.parse()`, which throws `ZodError`.
- Effect: the client sees `INTERNAL_SERVER_ERROR` with no field details. The UI shows "An unexpected error occurred." through `fetchJson()` (`src/hooks/api-client.ts:19-23`). By reading (probes P13, R2).
- Fix sketch: in `handleRouteError()`, add `if (error instanceof ZodError) return 400 VALIDATION_FAILED with error.flatten()`. In `parseJson()`, catch and rethrow as `new AppError(400, "INVALID_JSON", ...)`.

### 3. One permission is never enforced (fixed for three others in this repository)

- Evidence: `session:switch` appears only in `src/lib/auth/permissions.ts`. The other three formerly unchecked permissions are now used: `acknowledgment:read:*` at `acknowledgment-service.ts:24`, `audit:read` at `dashboard-service.ts:22`.
- Effect: anyone can switch personas (see Finding 1). The employee audit-feed leak described in earlier versions of this guide is closed here (`workflow-atomicity.test.ts:89-94`).
- Fix sketch: remove `session:switch` from the matrix, or check it in `POST /api/session` once real authentication exists.

### 4. UI hides actions by raw role, and disagrees with the server once

- Evidence: `canAuthor` in `src/components/policies/policies-screen.tsx:40-43` includes `PLATFORM_ADMIN`. The server rejects admin policy creation with `403 POLICY_OWNER_REQUIRED` (`policy-service.ts:129-131`; by reading, probe P10).
- Effect: Alice sees the "Create Policy" form, fills it in, and gets an error. The other UI checks happen to match the matrix today.
- Fix sketch: send a `capabilities` list (computed with `hasPermission()`) in `ViewerSummary` and drive the UI from it.

### 5. Pending-exception count on the dashboard ignored role (fixed here)

- Status in this repository: fixed. `getDashboard()` calls `countPendingExceptions(session)` (`dashboard-service.ts:32`), which counts only the employee's own requests for `EMPLOYEE` and the tenant's for everyone else (`exception-service.ts:204-209`); `workflow-atomicity.test.ts:89-94` pins it. The bullets below describe the earlier behaviour.
- Earlier behaviour: the count was tenant-wide (`countPendingExceptions(session.tenant.id)`), so an employee could see a number that included other people's requests.
- Remaining gap: the count gate is `policy:read`, not an exception-specific permission.

### 6. Check-then-act on duplicate keys and duplicate exception requests

- Evidence: `createPolicyWithInitialVersion()` checks `findPolicyByKey()` then calls `createPolicy()` (`policy-service.ts:133-144`). `requestException()` checks `findExceptionByAcknowledgment()` then calls `createExceptionRequest()` (`exception-service.ts:103-118`).
- Effect today: none. Every service function is synchronous, so two requests in one Node process cannot interleave between check and write. By reading.
- Effect after a Prisma swap: two concurrent requests can both pass the check. The schema already has the right backstops, `@@unique([tenantId, key])` on `Policy` (`prisma/schema.prisma:102`) and `@unique` on `ExceptionRequest.acknowledgmentId` (`schema.prisma:152`), so the second insert would fail with a Prisma `P2002` error. That error would then become a 500 (Finding 2).
- Fix sketch: keep the check for a nice message, and also map `P2002` to `409`.

## Debugging scenarios

| Symptom | Likely cause | Where to look |
| --- | --- | --- |
| Every page shows Mara Singh even though you never picked her | No cookie yet, so the default profile is used | `src/lib/auth/session.ts:18` |
| You picked Erin, an action failed, and now you are Mara | A failed `POST /api/session` reset the cookie | `src/app/api/session/route.ts:36-43` |
| The whole app shows a server error after you edited the cookie by hand | `RootLayout` calls `getSessionPayload()` with no try/catch, and an unknown profile id throws `401` | `src/app/layout.tsx:36`, `session.ts:26-28` |
| Platform admin gets "A tenant membership is required to author policies." | Admins have no membership in the seed | `policy-service.ts:129-131` |
| A form submit shows "An unexpected error occurred." | Zod rejected the payload; it was turned into a 500 | `src/lib/http/api.ts:38-47` |
| Compliance manager cannot acknowledge her own obligation | `COMPLIANCE_MANAGER` lacks `acknowledgment:acknowledge:self` | `permissions.ts:38-47` |
| A Globex user gets 404 on an id you can see in Acme | Cross-tenant ids are hidden on purpose | repository `find*` functions, for example `exception-repository.ts:25-30` |

## Exercises

1. **Question:** a request arrives with no cookie at `POST /api/exceptions/exception-erin-security/decision` and a valid body. What happens? **Answer:** the session becomes Mara (default), she has `exception:review`, the exception is `PENDING`, so the review succeeds with `200`.
2. **Question:** which roles can call `GET /api/reports/compliance` successfully? **Answer:** `ORG_OWNER`, `COMPLIANCE_MANAGER`, `AUDITOR` and `PLATFORM_ADMIN`. `EMPLOYEE` gets `403 FORBIDDEN` from `report-service.ts:23`.
3. **Question:** add a role `LEGAL_REVIEWER` with only `policy:read`. Which acknowledgments does it see on the dashboard? **Answer:** all tenant acknowledgments, because `listAcknowledgmentsForViewer()` only narrows the list for `EMPLOYEE` (`acknowledgment-service.ts:26`).
4. **Question:** why does a Globex compliance manager get 404, not 403, when reviewing `exception-erin-security`? **Answer:** `findExceptionById()` filters by the caller's tenant first (`exception-repository.ts:29`), so the record is simply not found.
