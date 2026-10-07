# Architecture Overview

Policy Ledger is a multi-tenant compliance portal built as a Next.js App Router application with a mock-backed service layer and a real Prisma/PostgreSQL schema. The runtime path is intentionally explicit: route handlers in `src/app/api/**/route.ts` resolve the active session with `getSessionContext()` from `src/lib/auth/session.ts`, validate input with Zod schemas in `src/lib/validation/*.ts`, call business logic in `src/services/*.ts`, and persist through tenant-scoped repositories in `src/repositories/*.ts`.

**Clarification:** the Prisma schema is "real" in the sense that it is a complete, valid-looking model. It is not used at runtime. Nothing under `src/` imports `@prisma/client` or reads `process.env` (checked with a search). Every read and write goes to the in-memory arrays in `src/lib/mock/mock-db.ts`.

Top-level folder map:

- `prisma/`
  `prisma/schema.prisma` defines the production data model for tenants, memberships, policies, versions, acknowledgments, exceptions, and audit logs.
- `src/app/`
  `src/app/page.tsx`, `src/app/policies/page.tsx`, `src/app/exceptions/page.tsx`, and `src/app/reports/page.tsx` mount the major product surfaces. `src/app/api/**/route.ts` holds REST handlers only.
- `src/components/`
  `src/components/layout/app-shell.tsx` owns shared chrome, while page-specific client screens like `src/components/policies/policies-screen.tsx` render API view models and fire mutations.
- `src/hooks/`
  `src/hooks/use-policies.ts`, `src/hooks/use-exceptions.ts`, and friends keep React Query usage out of page components.
- `src/lib/`
  `src/lib/auth/session.ts` resolves the current viewer, `src/lib/auth/permissions.ts` centralizes RBAC, `src/lib/validation/*.ts` owns input schemas, and `src/lib/mock/mock-db.ts` provides the zero-setup runtime store.
- `src/services/`
  `src/services/policy-service.ts`, `src/services/exception-service.ts`, `src/services/acknowledgment-service.ts`, `src/services/report-service.ts`, and `src/services/dashboard-service.ts` own business rules and orchestration.
- `src/repositories/`
  `src/repositories/policy-repository.ts`, `src/repositories/acknowledgment-repository.ts`, `src/repositories/exception-repository.ts`, and `src/repositories/audit-log-repository.ts` isolate data access and tenant scoping.
- `src/types/`
  `src/types/domain.ts` defines the domain vocabulary. `src/types/contracts.ts` defines API response shapes consumed by the UI.
- `src/tests/`
  Focused production-risk tests live in `src/tests/auth-permissions.test.ts`, `src/tests/validation-boundary.test.ts`, `src/tests/exception-state-transition.test.ts`, and `src/tests/data-isolation.test.ts`.

The important architectural simplification is deliberate: repositories run against `src/lib/mock/mock-db.ts` instead of Prisma so the project is inspectable without infrastructure. The production data shape is still first-class in `prisma/schema.prisma`, so a future repository swap can preserve the same service and route boundaries.

**Clarification:** the repository layer is the main path to the store, but not the only one. Three services also call `getMockDb()` directly:

| File:line | What it reads directly | Tenant-scoped? |
| --- | --- | --- |
| `src/services/policy-service.ts:52-54` | `db.users` (to look up an owner's name) | Users are global, so no tenant filter is needed |
| `src/services/policy-service.ts:74-76` | `db.memberships` by `policy.ownerMembershipId` | No filter, but the id comes from a tenant-scoped policy |
| `src/services/policy-service.ts:89-95` | `db.exceptionRequests`, filtered inline by `tenantId` | Yes, but the filter is written in the service, not the repository |
| `src/services/exception-service.ts:35,40` | `db.users` (requester name) | Global table |
| `src/services/dashboard-service.ts:23,40` | `db.users` (audit actor name) | Global table |

None of these leak data across tenants today, which follows from the repository filters; probe P6 in [testing-rationale.md](../learning/testing-rationale.md#probes-and-expected-results) describes the test that would pin it. But a swap to Prisma has to replace these direct reads too, not just the four repository files.

## Line counts (what is actually in the repo)

These counts let you size the reading. They come from `wc -l` on the checked-in files, blank lines and header comments included.

| Area | Files | Lines |
| --- | --- | --- |
| API route handlers (`src/app/api/**/route.ts`) | 8 | about 240 |
| Services (`src/services/*.ts`) | 6 | about 655 |
| Repositories (`src/repositories/*.ts`) | 4 | about 280 |
| Auth, errors, http, validation, utils (`src/lib/**` except mock) | 10 | about 335 |
| Mock store and seed (`src/lib/mock/*.ts`) | 2 | about 400 |
| UI screens, layout, providers, pages (`src/components/**`, `src/app/**/*.tsx`) | 12 | about 865 |
| Hooks (`src/hooks/*.ts`) | 6 | about 240 |
| Tests (`src/tests/*.test.ts`) | 4 | about 140 |

The honest size of the business logic is about 1,270 lines (services, repositories, and the non-mock `src/lib` files). The docs in this folder stay inside that boundary.

## Route table

Every API route follows the same shape: `try { session; params; body/query parse; service call; json } catch { handleRouteError }`. The table lists the exact order, because it decides which error you see first.

| Method and path | File | Order inside the handler | Service-level gate | Success status |
| --- | --- | --- | --- | --- |
| `GET /api/session` | `src/app/api/session/route.ts:15-21` | session (via `getSessionPayload()`) | none | 200 |
| `POST /api/session` | `src/app/api/session/route.ts:23-45` | body parse, then `resolveSessionContext(profileId)`, then set cookie. **No** current-session lookup. | none (`session:switch` is never checked) | 200 |
| `GET /api/dashboard` | `src/app/api/dashboard/route.ts:12-19` | session, service | `policy:read` (inside `listPoliciesForViewer()`, `policy-service.ts:57`) | 200 |
| `GET /api/policies` | `src/app/api/policies/route.ts:14-25` | session, service | `policy:read` | 200 |
| `POST /api/policies` | `src/app/api/policies/route.ts:27-36` | session, body parse, service | `policy:create`, then membership required, then duplicate key check; nested `policy:publish` | 201 |
| `POST /api/policies/[policyId]/versions` | `src/app/api/policies/[policyId]/versions/route.ts:17-26` | session, params, body parse, service | `policy:publish`, then tenant-scoped policy lookup | 201 |
| `POST /api/acknowledgments/[acknowledgmentId]` | `src/app/api/acknowledgments/[acknowledgmentId]/route.ts:17-26` | session, params, body parse, service | `acknowledgment:acknowledge:self`, tenant lookup, owner check, not-`EXEMPTED` check | 200 |
| `GET /api/exceptions` | `src/app/api/exceptions/route.ts:14-25` | session, service | none (employees are filtered to their own requests) | 200 |
| `POST /api/exceptions` | `src/app/api/exceptions/route.ts:27-35` | session, body parse, service | `exception:request:self`, tenant lookup, owner check, one-request-per-acknowledgment check | 201 |
| `POST /api/exceptions/[exceptionId]/decision` | `src/app/api/exceptions/[exceptionId]/decision/route.ts:17-26` | session, params, body parse, service | `exception:review`, tenant lookup, `PENDING`-only check | 200 |
| `GET /api/reports/compliance` | `src/app/api/reports/compliance/route.ts:13-27` | session, query parse, service | `report:read`, then nested `policy:read` | 200 |

Because session resolution runs first in every handler except `POST /api/session`, a broken cookie gives a 401 even when the body is also invalid.

## Layer rules, and where they hold

| Rule the docs state | Holds? | Evidence |
| --- | --- | --- |
| Routes contain no business logic | Yes | Each route is 10-20 lines of glue. The one exception is `POST /api/session`, which writes a cookie in its `catch` block (`src/app/api/session/route.ts:36-43`). |
| Permission checks live in services | Mostly | Every mutation calls `requirePermission()` first. Read paths are uneven: `listAcknowledgmentsForViewer()` (`acknowledgment-service.ts:23`), `listExceptionsForViewer()` (`exception-service.ts:64`) and `getDashboard()` have no permission call of their own. |
| Tenant scoping lives in repositories | Mostly | All repository list/find functions filter on `tenantId`. See the direct-read table above for the exceptions. |
| The UI does not decide permissions | No | Screens compare raw roles to decide what to show: `canReview` in `src/components/exceptions/exceptions-screen.tsx:36-39`, `canAuthor` in `src/components/policies/policies-screen.tsx:40-43`, and the employee-only acknowledge button in `src/components/dashboard/dashboard-screen.tsx:116`. The server still enforces, so this is a drift risk, not a hole. It is the exact pattern the header of `src/lib/auth/permissions.ts:5` warns against. |
| Writes are atomic | No | `publishPolicyVersion()` does archive, create, pointer update, N acknowledgment inserts and an audit insert as separate array writes (`policy-service.ts:192-233`). The code says so itself in a senior note at `policy-service.ts:236`. In a single Node process the mock cannot interleave, because every service function is synchronous. |

## Module dependency sketch

```text
src/app/api/*/route.ts
  -> src/lib/auth/session.ts        (getSessionContext, resolveSessionContext)
  -> src/lib/validation/*.ts        (zod schemas)
  -> src/lib/http/api.ts            (parseJson, jsonOk, jsonCreated, handleRouteError)
  -> src/services/*.ts
       -> src/lib/auth/permissions.ts (requirePermission)
       -> src/repositories/*.ts
            -> src/lib/mock/mock-db.ts -> src/lib/mock/seed-data.ts
       -> src/lib/mock/mock-db.ts     (direct reads, see table above)

src/app/layout.tsx -> src/services/session-service.ts -> src/lib/auth/session.ts
src/components/** -> src/hooks/*.ts -> fetch('/api/...')
```

Service-to-service calls are one-way. `report-service` and `dashboard-service` call the three domain services. Nothing calls back into them.

## Code that exists but is not used

Found by searching for each exported name.

| Symbol | Defined at | Used? |
| --- | --- | --- |
| `isPast()` | `src/lib/utils/date.ts:16` | Never called. This is why acknowledgments never turn `OVERDUE` (see [domain-model.md](domain-model.md#findings)). |
| `formatShortDate()` | `src/lib/utils/date.ts:20` | Never called. The dashboard uses `toLocaleDateString()` instead (`dashboard-screen.tsx:108`). |
| `hasPermission()` outside `permissions.ts` | `src/lib/auth/permissions.ts:69` | Only called by `requirePermission()`. Nothing uses it for read-side filtering. |
| Permission `session:switch` | `src/lib/auth/permissions.ts:21` | Granted to every role, never checked. (`acknowledgment:read:*` and `audit:read` are checked in this repository: `acknowledgment-service.ts:24`, `dashboard-service.ts:22`.) |
| `DRAFT` version status | `src/types/domain.ts:20`, `prisma/schema.prisma:28` | Never assigned. Versions are created directly as `PUBLISHED` (`policy-service.ts:198`). |
| `@prisma/client` dependency | `package.json` | Never imported. |

## Where to go next

- Sessions, roles and enforcement: [auth-and-permissions.md](auth-and-permissions.md)
- Entities, statuses and invariants: [domain-model.md](domain-model.md)
- Request walkthroughs with exact status codes: [request-lifecycle.md](request-lifecycle.md)
