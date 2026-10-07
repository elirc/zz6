# Build Journal

## Stage 1 — Product framing and first architecture choice
Built: The project summary, domain vocabulary, and multi-tenant direction were anchored in `src/types/domain.ts`.
Decision: Model this as a multi-tenant SaaS compliance portal instead of a single-company internal tool.
Why it matters: Policy acknowledgments and audit reports are security-sensitive, so tenant context must be a first-class boundary.
Options considered:
- Single-tenant internal portal
  Pros: simpler auth and queries.
  Cons: no tenant isolation story; less realistic for a reusable compliance product.
  Future pain: adding tenants later would cut across every repository and session call.
- Multi-tenant with ad hoc tenant filters in routes
  Pros: fast to start.
  Cons: hard to review and easy to miss a filter.
  Future pain: one missed query becomes a cross-customer leak.
- Multi-tenant with tenant-aware session plus repository scoping
  Pros: explicit, reviewable, and easy to trace.
  Cons: slightly more upfront structure.
  Future pain: lower, because the boundary is centralized.
Chosen: Multi-tenant with tenant-aware session plus repository scoping.
Why this choice won: It teaches the strongest backend habit in this domain: tenant isolation belongs in auth/session and repositories, not in scattered controller code.
What different engineers notice:
- Junior: “tenantId is another field.”
- Mid-level: “tenantId belongs in every data access path.”
- Senior: “missing tenant scoping is a severity-1 data leak, so the architecture must make omission hard.”

## Stage 2 — Stack choice and zero-setup runtime strategy
Built: `prisma/schema.prisma`, the service/repository split, and the mock persistence layer in `src/lib/mock/mock-db.ts`.
Decision: Keep the default stack shape, but run repositories against an in-memory store while still defining the real Prisma/PostgreSQL schema.
Why it matters: The user wanted shipping and learning over infrastructure setup.
Options considered:
- Full live Prisma + PostgreSQL runtime
  Pros: closest to production.
  Cons: setup friction and environment dependency.
  Future pain: harder for a learner to inspect quickly.
- Pure mock app with no production schema
  Pros: fastest possible start.
  Cons: loses the relational design lesson.
  Future pain: no clear upgrade path to real persistence.
- Prisma schema plus mock repositories
  Pros: teaches both the production model and clean repository boundaries.
  Cons: runtime and schema are not the same implementation yet.
  Future pain: repository swap still required, but service contracts stay stable.
Chosen: Prisma schema plus mock repositories.
Why this choice won: It preserves realistic modeling without blocking the code walkthrough on infra.
What different engineers notice:
- Junior: “the mock store is convenient.”
- Mid-level: “the repository seam means the mock can be swapped out later.”
- Senior: “the important part is that the service contracts do not care which persistence engine sits underneath.”

## Stage 3 — Auth and permission boundaries
Built: `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, and `src/services/session-service.ts`.
Decision: Use a custom demo-session profile flow instead of wiring a full third-party auth provider.
Why it matters: The project needs real RBAC and tenant context, but it is a learning artifact, not an identity integration exercise.
Options considered:
- Third-party auth library from day one
  Pros: production-ready login features.
  Cons: more setup, more abstraction, harder to read for a junior engineer.
  Future pain: reading the code requires understanding library conventions first.
- Fake auth in the UI only
  Pros: fastest demo.
  Cons: backend does not really enforce anything.
  Future pain: teaches the wrong lesson.
- Custom demo-session cookie plus backend enforcement
  Pros: the auth path is visible in code and every service still enforces RBAC against the resolved session. (Note: there is no authentication step — the cookie is an unsigned profile id, and no cookie means the compliance manager; see the reality check at the end of this file.)
  Cons: not a full production identity system.
  Future pain: would need replacement for real deployment, but service authorization already has the right shape.
Chosen: Custom demo-session cookie plus backend enforcement.
Why this choice won: It keeps the learning surface in our code, not hidden inside a black-box auth framework.
What different engineers notice:
- Junior: “there is a cookie and a current user.”
- Mid-level: “the session also carries tenant context and membership.”
- Senior: “the point is not login UX, it is whether every request has a trustworthy auth context.”

## Stage 4 — Domain workflows and reporting
Built: `src/services/policy-service.ts`, `src/services/acknowledgment-service.ts`, `src/services/exception-service.ts`, `src/services/report-service.ts`, and `src/services/dashboard-service.ts`.
Decision: Use service-layer orchestration rather than direct repository calls from routes.
Why it matters: Policy publication and exception review are not CRUD writes; they are business workflows.
Options considered:
- Routes call repositories directly
  Pros: fewer files.
  Cons: versioning, permission, and audit logic gets duplicated.
  Future pain: every new route becomes a new place to forget a rule.
- Fat repositories with business logic inside data access
  Pros: fewer service files.
  Cons: mixes persistence concerns with domain rules.
  Future pain: testing and review become muddled.
- Thin routes, service workflows, focused repositories
  Pros: explicit ownership and easier tests.
  Cons: more structure up front.
  Future pain: lower because responsibilities stay stable.
Chosen: Thin routes, service workflows, focused repositories.
Why this choice won: It is the clearest way to teach stronger backend thinking in a CRUD-heavy product.
What different engineers notice:
- Junior: “there are more layers.”
- Mid-level: “each layer has a different reason to change.”
- Senior: “this reduces the blast radius of future product changes.”

## Stage 5 — Client data strategy
Built: `src/components/providers/app-providers.tsx`, `src/hooks/*.ts`, and the page screens under `src/components/**`.
Decision: Use REST endpoints plus React Query rather than tRPC or server-only rendering for everything.
Why it matters: The project requirements favored REST and React Query, and the explicit request path is useful for learning.
Options considered:
- tRPC
  Pros: tight end-to-end typing.
  Cons: hides the HTTP boundary this project is trying to teach.
  Future pain: less useful for learners targeting mixed or non-tRPC codebases.
- Pure server components with no client cache layer
  Pros: fewer moving parts.
  Cons: weaker demonstration of mutation invalidation and client data flow.
  Future pain: less representative of interactive admin products.
- REST plus React Query
  Pros: explicit boundaries, familiar enterprise pattern, clear invalidation story.
  Cons: more boilerplate than tRPC.
  Future pain: manageable because contracts are explicit.
Chosen: REST plus React Query.
Why this choice won: It matches the product style and makes request lifecycles easy to trace.
What different engineers notice:
- Junior: “hooks hide fetch boilerplate.”
- Mid-level: “query keys and invalidation are part of the architecture.”
- Senior: “persona switches and cross-page invalidation are data-consistency problems, not just UX details.”

## Stage 6 — Verification and learning artifacts
Built: Focused tests in `src/tests/*.test.ts` and the docs in `docs/architecture/*` and `docs/learning/*`.
Decision: Keep tests light but aimed at the highest-risk production failures.
Why it matters: A small test suite is only valuable if it guards the expensive bugs.
Outcome: Permission rejection, validation failure, invalid state transition, and tenant isolation are all covered.

## PR Slices

### Slice 1 — Domain skeleton, schema, and mock persistence
Purpose in one sentence: Establish the shared domain language, production schema, and zero-setup persistence boundary.
Novel logic files:
- `prisma/schema.prisma`
- `src/types/domain.ts`
- `src/types/contracts.ts`
- `src/lib/mock/seed-data.ts`
- `src/lib/mock/mock-db.ts`
Reviewer focus:
- `prisma/schema.prisma`
  Verify `Policy` and `PolicyVersion` are separated and tenant-owned tables all carry `tenantId`.
- `src/lib/mock/seed-data.ts`
  Verify the seed data includes cross-tenant records and non-happy-path states like overdue acknowledgments and pending exceptions.
- `src/lib/mock/mock-db.ts`
  Verify the singleton store and reset helper behave predictably for runtime and tests.
Junior reviewer miss: Approving seed data that only covers happy paths and never exercises permission or state-machine branches.

### Slice 2 — Auth, session context, and RBAC
Purpose in one sentence: Make every request resolve a tenant-aware viewer before business logic runs.
Novel logic files:
- `src/lib/auth/session.ts`
- `src/lib/auth/permissions.ts`
- `src/services/session-service.ts`
- `src/app/api/session/route.ts`
Reviewer focus:
- `src/lib/auth/session.ts`
  Verify `resolveSessionContext()` rejects non-platform users without a membership in the active tenant.
- `src/lib/auth/permissions.ts`
  Verify the permission matrix matches the intended role boundaries.
- `src/app/api/session/route.ts`
  Verify profile switching validates the requested profile before setting the cookie.
Junior reviewer miss: Accepting session switching that updates a cookie without proving the new profile is valid.

### Slice 3 — Policy, version, and acknowledgment workflow
Purpose in one sentence: Build the core compliance workflow for policy publishing and required acknowledgments.
Novel logic files:
- `src/repositories/policy-repository.ts`
- `src/repositories/acknowledgment-repository.ts`
- `src/repositories/audit-log-repository.ts`
- `src/services/policy-service.ts`
- `src/services/acknowledgment-service.ts`
- `src/app/api/policies/route.ts`
- `src/app/api/policies/[policyId]/versions/route.ts`
- `src/app/api/acknowledgments/[acknowledgmentId]/route.ts`
Reviewer focus:
- `src/services/policy-service.ts`
  Verify `publishPolicyVersion()` archives the old version, increments correctly, fans out acknowledgments, and writes an audit event.
- `src/repositories/policy-repository.ts`
  Verify every policy lookup is tenant-scoped.
- `src/services/acknowledgment-service.ts`
  Verify self-acknowledgment checks both permission and `userId` ownership.
Junior reviewer miss: Approving publication logic that creates the version but forgets the downstream acknowledgment obligations.

### Slice 4 — Exception state machine and reports
Purpose in one sentence: Add exception request/review behavior and audit-ready reporting.
Novel logic files:
- `src/repositories/exception-repository.ts`
- `src/services/exception-service.ts`
- `src/services/report-service.ts`
- `src/services/dashboard-service.ts`
- `src/app/api/exceptions/route.ts`
- `src/app/api/exceptions/[exceptionId]/decision/route.ts`
- `src/app/api/reports/compliance/route.ts`
Reviewer focus:
- `src/services/exception-service.ts`
  Verify `reviewException()` only accepts `PENDING` records and updates the linked acknowledgment on approval.
- `src/services/report-service.ts`
  Verify report metrics are built from tenant-scoped reads and not global arrays.
- `src/app/api/reports/compliance/route.ts`
  Verify query parsing stays in the validation boundary.
Junior reviewer miss: Approving a state transition that updates the exception but forgets the linked acknowledgment state.

### Slice 5 — Client screens, hooks, tests, and docs
Purpose in one sentence: Expose the workflows through thin UI surfaces and document how to read the codebase.
Novel logic files:
- `src/components/layout/app-shell.tsx`
- `src/components/layout/session-switcher.tsx`
- `src/components/dashboard/dashboard-screen.tsx`
- `src/components/policies/policies-screen.tsx`
- `src/components/exceptions/exceptions-screen.tsx`
- `src/components/reports/reports-screen.tsx`
- `src/hooks/use-*.ts`
- `src/tests/*.test.ts`
- `docs/architecture/*`
- `docs/learning/*`
Reviewer focus:
- `src/components/layout/session-switcher.tsx`
  Verify persona switches clear React Query cache before refreshing the shell.
- `src/hooks/use-policies.ts`
  Verify policy mutations invalidate downstream caches, not just the immediate screen.
- `src/tests/exception-state-transition.test.ts`
  Verify the test guards the real production risk, not just superficial output.
Junior reviewer miss: Approving the UI because it looks complete without checking that cache invalidation preserves tenant boundaries.

## Reality check: what the code shows today

The stages above describe intent. This section records, with file:line evidence, where the shipped code matches it and where it does not. Everything here is by reading; nothing was executed. Each item ends with a **Check** you can confirm in the code.

### Stage 1 (multi-tenancy) — mostly delivered
- Every repository function filters by `tenantId` (for example `src/repositories/policy-repository.ts:17-20`, `src/repositories/exception-repository.ts:25-30`), and cross-tenant ids produce 404s rather than 403s.
- Services still read the global store in a few places (`policy-service.ts:62`, `:88-93`; `exception-service.ts:35`; `dashboard-service.ts:23`), and every viewer receives every tenant's session profiles (`src/lib/auth/session.ts:53-55`, used by `dashboard-service.ts:27`).
- **Check:** `listSessionProfiles()` returns `getMockDb().sessionProfiles` with no tenant filter.

### Stage 2 (Prisma schema plus mock repositories) — the schema is not used at runtime
- No file under `src` imports `@prisma/client`; all persistence is `src/lib/mock/mock-db.ts`, a `globalThis` singleton that is reset only by `resetMockDb()` (`:75-77`). Restarting the server discards every write.
- Writes mutate objects in place (`Object.assign` in `acknowledgment-repository.ts:60`, `exception-repository.ts:67`), but every mutating service runs inside `withMockTransaction()` (`src/lib/mock/mock-db.ts:83-97`), which swaps in a `structuredClone` of the store and restores the original on any throw. `src/tests/workflow-atomicity.test.ts` pins the rollback for create, publish, review and acknowledge.
- **Check:** a search for `@prisma/client` under `src` finds nothing.

### Stage 3 (auth and permissions) — RBAC yes, authentication no
- The cookie holds a profile id, is set with `httpOnly: false` and no signature (`src/app/api/session/route.ts:29-33`), and a missing cookie resolves to `profile-acme-compliance` (`session.ts:13`, `:18`). Any caller can therefore act as any seeded persona, and an anonymous caller acts as a compliance manager.
- A failed switch resets the cookie to that same default (`route.ts:36-43`).
- **Check:** `getSessionContext()` contains no password, token, or signature verification — only a cookie read and a lookup.

### Stage 4 (workflows) — guards exist for exceptions, not for acknowledgments
- `reviewException()` enforces `PENDING`-only review (`exception-service.ts:152-158`).
- `acknowledgePolicy()` rejects `EXEMPTED` (`acknowledgment-service.ts:75-77`) and is idempotent for `ACKNOWLEDGED` (`:79`).
- Nothing writes `OVERDUE`; `isPast()` (`src/lib/utils/date.ts:16-18`) has no caller.
- Publishing a new version does not close the previous version's open acknowledgments (`policy-service.ts:188-221` only creates).
- **Check:** search `src/services` for the string `"OVERDUE"` — it appears only in read filters (`dashboard-service.ts:31`, `report-service.ts:32`, `:52`) and in the exception eligibility checks (`exception-service.ts:99`, `:169`), never in a write.

### Stage 5 (client data) — invalidation is thorough, failure handling is not
- Each mutation hook invalidates the dashboard, policies, exceptions (except `useCreatePolicy()`), and compliance-report keys.
- `fetchJson()` surfaces only `error.message` (`src/hooks/api-client.ts:19-24`), so a 500 from an unmapped `ZodError` shows "An unexpected error occurred." with no field details.
- **Check:** `src/lib/http/api.ts:24-48` has exactly two branches: `AppError` and everything else.

### Stage 6 (verification) — four focused tests plus an atomicity suite
- `src/tests/*.test.ts` holds four single-test files (authoring permission, schema rejection, exception transition, tenant isolation) plus `workflow-atomicity.test.ts`, which covers input preflight, rollback, acknowledgment idempotency, exception eligibility and the employee dashboard. None covers routes, the session cookie, or reports.
- **Check:** `package.json` `test` runs `node node_modules/tsx/dist/cli.mjs --test src/tests/*.test.ts`, so `npm install` is required first.

### What the next slice should contain
1. Replace the default-profile fallback with a 401 (or the least-privileged profile) and stop resetting the cookie on failure.
2. Map `ZodError` and JSON parse failures to 400 in `handleRouteError()` / `parseJson()`.
3. Compute `OVERDUE` on read.
4. Close or supersede previous-version acknowledgments when publishing.
5. Add route-level tests for items 1 and 2, written to fail first.

