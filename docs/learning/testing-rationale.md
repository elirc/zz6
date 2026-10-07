# Testing Rationale

`employee cannot create a policy` in `src/tests/auth-permissions.test.ts`

This is exactly the kind of test I would ask for in code review because the UI already hides authoring actions from employees, and weaker reviews often stop there. The real failure mode is a direct API call that bypasses the UI and reaches `createPolicyWithInitialVersion()` in `src/services/policy-service.ts`. This test proves the backend still rejects the request through `requirePermission()` in `src/lib/auth/permissions.ts`. A fuller production suite would add endpoint-level tests around `POST /api/policies`, platform-admin coverage, and audit-log assertions.

`policy schema rejects lowercase keys and too-short body text` in `src/tests/validation-boundary.test.ts`

This matters because malformed payloads are rarely caught by UI code alone. Scripts, stale clients, or admin mistakes hit APIs directly. The test keeps the Zod boundary in `src/lib/validation/policy-schemas.ts` honest and protects the service layer from invalid identifiers and paper-thin policy content. A stronger production suite would assert the exact error paths returned by the route handler and cover boundary values for `ackWindowDays`, `requiredRoles`, and `effectiveAt`.

**Correction:** "assert the exact error paths returned by the route handler" would currently fail. The route turns a `ZodError` into `500 INTERNAL_SERVER_ERROR`, not a 400, because `handleRouteError()` only maps `AppError` (`src/lib/http/api.ts:24-47`). Writing that route-level test is the fastest way to expose the bug.

`reviewing an already-decided exception is rejected` in `src/tests/exception-state-transition.test.ts`

This is the highest-value workflow test in the repo because exception review is not plain CRUD; it is a state machine with audit implications. The regression it guards against is subtle but serious: an engineer refactors `reviewException()` in `src/services/exception-service.ts`, removes the `PENDING` guard, and suddenly reviewers can rewrite historical decisions. A more complete suite would verify the linked acknowledgment moves to `EXEMPTED` on approval, stays unchanged on rejection, and emits the right audit event.

`globex viewer cannot see acme policies` in `src/tests/data-isolation.test.ts`

This is the test that protects the worst class of SaaS bug in the project. `listPoliciesForViewer()` in `src/services/policy-service.ts` ultimately depends on tenant-scoped reads from `src/repositories/policy-repository.ts`; this test makes sure that tenant boundary survives the full service path. A more thorough production suite would cover every repository with cross-tenant fixtures, add endpoint-level assertions on report payloads, and verify audit logs and exceptions are equally isolated.

## `workflow-atomicity.test.ts` (this repository only)

A larger `node:test` suite that pins the fixes this repository has over its sibling. By reading the file:

| Lines | What it pins |
| --- | --- |
| 20-26 | malformed create/publish input (invalid or impossible dates, bad `ackWindowDays`, empty or duplicate roles) throws `ZodError` from the service and leaves the store unchanged |
| 27-39 | a successful create then publish produces version 1 then 2, archives version 1, de-duplicated recipients, the expected `dueAt`, and the audit actions in order |
| 40-52 | a failure injected late (through a mocked `Math.random`, which `generateId()` calls) rolls back every create/publish mutation |
| 53-65 | review refuses a missing or inconsistent linked acknowledgment, an unknown decision, another tenant (404), and an employee (403), without changing the store |
| 66-74 | an audit failure during approval rolls back both the exception and the exemption; an approved exception cannot be reviewed again; an exempted acknowledgment cannot be acknowledged |
| 75-81 | acknowledgment rollback on audit failure, idempotent retry, and 403 on someone else's record |
| 82-88 | exception requests need the employee's own, uncompleted acknowledgment for the current version |
| 89-94 | employees see only their own pending-exception count and no audit feed |
| 95-97 | `withMockTransaction()` rejects asynchronous work and restores the store |

The mocked `Math.random` failures are a clever way to fail "late", but they couple the tests to the fact that `generateId()` (`src/lib/mock/mock-db.ts:79-81`) is the last call before each write.

## Does `npm test` run these tests?

`package.json` defines `"test": "node node_modules/tsx/dist/cli.mjs --test src/tests/*.test.ts"`.

- It needs `npm install`. `tsx` does two jobs here: it strips TypeScript, and it resolves the `@/*` alias from `tsconfig.json` (`"paths": { "@/*": ["./src/*"] }`). Every test file imports through `@/`.
- The glob `src/tests/*.test.ts` is expanded by the shell. In Git Bash or a POSIX shell that works. In `cmd.exe` the literal string is passed to `tsx`. Node's test runner also accepts glob patterns itself since Node 21, so it should still work, but this was not checked on `cmd.exe`.
- There is no CI configuration in the repo (no `.github/` folder), so nothing runs the tests automatically.
- There is no `test.after` or isolation between files beyond `resetMockDb()` in each file's `beforeEach`. Node runs each test file in its own process by default, so the `globalThis` store is not shared between files.

### Without `npm install`

Nothing was executed while writing this guide. From reading: the script path `node_modules/tsx/dist/cli.mjs` does not exist until dependencies are installed, plain Node does not resolve the `@/*` alias, and `validation-boundary.test.ts` needs the real `zod` package. The three service-level tests import nothing from Next.js or zod (check their import lines and the imports of the services they call), so with a loader that maps `@/` to `src/` they should be runnable without installing the rest of the stack.

## What each test proves, and what it does not

| Test | Proves | Does not prove |
| --- | --- | --- |
| `employee cannot create a policy` | `requirePermission()` rejects `EMPLOYEE` for `policy:create` with `403 FORBIDDEN` | That `POST /api/policies` returns 403 (the route is not called); that auditors are also rejected; that nothing was written (it does not inspect the store); that a platform admin gets `POLICY_OWNER_REQUIRED` |
| `policy schema rejects lowercase keys and too-short body text` | `createPolicySchema.safeParse()` fails for that payload | **Which** rule failed. The payload breaks two rules at once (lowercase `key` and a 9-char `bodyMarkdown`), so the test still passes if either rule is deleted. It also says nothing about the HTTP status. |
| `reviewing an already-decided exception is rejected` | A `REJECTED` exception cannot be re-reviewed; the error is `409 INVALID_EXCEPTION_TRANSITION` | The approve path; the acknowledgment change on approval; that the first review wrote an audit entry; that `APPROVED` is also terminal |
| `globex viewer cannot see acme policies` | `listPoliciesForViewer()` for Globex returns only `policy-globex-remote` | Isolation of acknowledgments, exceptions, audit logs, reports, or any write path. It also does not prove the reverse direction (Acme cannot see Globex). |

## Probes and expected results

None of these probes was executed for this guide, and none is committed. Each is a small test you can write against the **real** service, repository, auth and route code, calling services with a session from `resolveSessionContext()` and calling `resetMockDb()` in `beforeEach`, as the existing tests do. Route-level probes (R1-R3) also need `next/headers` replaced by an in-memory cookie jar. The "Expected" column is derived by reading the cited code and `src/lib/mock/seed-data.ts`.

| Probe | What to check | Expected (by reading) |
| --- | --- | --- |
| P1 | No cookie | Session is `profile-acme-compliance` (`COMPLIANCE_MANAGER`) with `policy:create`, `policy:publish`, `exception:review`, `report:read` |
| P1b | Cookie with unknown id | `401 INVALID_SESSION` (no fallback to the default) |
| P1c | Cookie set to `profile-platform-acme` | `PLATFORM_ADMIN`, `membership: null`, all 11 permissions |
| P2 | Approve `exception-erin-security` as owner | Exception `APPROVED`, reviewer `user-olivia`, acknowledgment `EXEMPTED`, audit `exception.approved` |
| P3 | Reject, then request again | Acknowledgment stays `OVERDUE` with `exceptionId` set; new request gets `409 EXCEPTION_EXISTS` |
| P4 | Second review; auditor and employee review | `409 INVALID_EXCEPTION_TRANSITION`; `403 FORBIDDEN` for both |
| P5 | Acknowledge `OVERDUE`; acknowledge twice | `OVERDUE` -> `ACKNOWLEDGED`; the second call returns the same record unchanged (`acknowledgment-service.ts:79`) and writes no second audit entry |
| P5b | Acknowledge while exception pending, then approve | acknowledgment `ACKNOWLEDGED`; the review then fails with `409 EXCEPTION_NOT_ELIGIBLE` (`exception-service.ts:167-171`) and the exception stays `PENDING` |
| P5c | Exempted / foreign / already-acknowledged | `409 ACKNOWLEDGMENT_EXEMPTED`; `403 ACKNOWLEDGMENT_FORBIDDEN`; exception request on an acknowledged record is refused with `409 EXCEPTION_NOT_ELIGIBLE` |
| P6 | Globex user acts on Acme ids | `404 EXCEPTION_NOT_FOUND`, `404 ACKNOWLEDGMENT_NOT_FOUND`, `404 POLICY_NOT_FOUND`; Globex report and Acme dashboard audit list contain no other-tenant ids |
| P7 | Report as auditor and as employee | Employee `403`. Auditor: totalPolicies 2, publishedPolicies 2, completion 60, overdue 1, pending exceptions 1, `profiles: []` from the service, `overdueAcknowledgments` list has 5 rows without the filter and 1 with it |
| P8 | Publish Code of Conduct v3 targeting employee + manager | versionNumber 3; v2 `ARCHIVED`; Erin has v2 and v3 both `PENDING`; completion drops to 42.9; `assignedCount` 2; `dueAt` = effectiveAt + 7 days |
| P9 | Dashboard as Erin | No `audit:read`, so `recentAuditLogs` is `[]` (`dashboard-service.ts:22`); `pendingExceptions` 1 (her own); 7 profiles returned |
| P10 | Platform admin | Create: `403 POLICY_OWNER_REQUIRED`. Publish a new Security version: succeeds. Acknowledgment list: tenant-wide, because `membership` is `null` and only `EMPLOYEE` is narrowed |
| P11 | Duplicate key; manager-only policy | `409 DUPLICATE_POLICY_KEY`; employee does not see `MGR-ONLY`, auditor does |
| P12 | Felix's acknowledgment due 2026-04-10 | Still `PENDING` today |
| P13 | `handleRouteError(new SyntaxError())` and `handleRouteError(new AppError(409, ...))` | 500 `INTERNAL_SERVER_ERROR`; 409 |
| P14 | Exception list scope | Felix 0, Erin 1 (own), auditor 1 (tenant) |
| R1 | `POST /api/session` with unknown profile, cookie was employee | `401 INVALID_SESSION`; cookie is now `profile-acme-compliance` |
| R2 | `POST /api/session` with `{not json`, cookie was auditor | `500`; cookie is now `profile-acme-compliance` |
| R3 | `POST /api/session` to the admin profile | `200`, viewer `PLATFORM_ADMIN`, cookie set |

What these probes cannot cover without more setup:

- Real zod behaviour (schema limits, the `ZodError` -> 500 path) needs the `zod` package installed.
- The React screens and hooks need Next.js, React and React Query.

## Tests worth adding, tied to findings

Each of these is small, needs no new tooling, and, by reading, would fail today where noted.

| Test | Asserts | Today | Finding |
| --- | --- | --- | --- |
| `missing cookie does not grant review rights` | `getSessionContext()` with no cookie cannot call `reviewException()` | Fails | [auth Finding 1](../architecture/auth-and-permissions.md#findings) |
| `failed session switch keeps the old cookie` | After `POST /api/session` with a bad id, the cookie is unchanged | Fails | auth Finding 1 |
| `invalid policy payload returns 400` | `POST /api/policies` with a lowercase key returns 400 with field errors | Fails (500) | auth Finding 2 |
| `employee dashboard has no audit entries` | `getDashboard(erin).recentAuditLogs` is empty | Already covered by `workflow-atomicity.test.ts:89-94` | auth Finding 3 |
| `approval exempts the acknowledgment` | After approval, the linked acknowledgment is `EXEMPTED` and the last audit action is `exception.approved` | Should pass (P2) | coverage gap |
| `rejection leaves the acknowledgment unchanged` | Status and `acknowledgedAt` unchanged after rejection | Should pass (P3) | coverage gap |
| `publishing closes old obligations` | After v3, Erin has no open v2 acknowledgment | Fails | [domain Finding 2](../architecture/domain-model.md#findings) |
| `past-due acknowledgments read as OVERDUE` | Felix's acknowledgment reads `OVERDUE` | Fails | domain Finding 1 |
| `re-acknowledge is idempotent` | Second call keeps the first `acknowledgedAt` and writes no second audit entry | Already covered by `workflow-atomicity.test.ts:75-81` | domain Finding 4 |
| `schema rejects lowercase key alone` | A payload that is valid except for `key: "bad-key"` fails | Should pass | sharpens the existing validation test |
| `acme cannot act on globex ids` | 404 for each mutation with a Globex id | Should pass (P6) | widens the isolation test |

## A note on test style

The existing tests call services directly with a session from `resolveSessionContext()`. That is a good fit for this code base, because services are synchronous and the store resets in `beforeEach`. The gap is the thin layer above: route order, zod mapping, and the session cookie. Those bugs (Findings 1 and 2) live exactly in the layer no test touches.
