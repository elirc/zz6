# Domain Model

```mermaid
erDiagram
  Tenant ||--o{ Membership : contains
  Tenant ||--o{ Policy : owns
  Tenant ||--o{ PolicyVersion : scopes
  Tenant ||--o{ Acknowledgment : scopes
  Tenant ||--o{ ExceptionRequest : scopes
  Tenant ||--o{ AuditLog : scopes

  User ||--o{ Membership : joins
  User ||--o{ PolicyVersion : creates
  User ||--o{ Acknowledgment : receives
  User ||--o{ ExceptionRequest : requests
  User ||--o{ ExceptionRequest : reviews
  User ||--o{ AuditLog : acts

  Membership ||--o{ Policy : owns
  Policy ||--o{ PolicyVersion : versions
  PolicyVersion ||--o{ Acknowledgment : generates
  Acknowledgment ||--o| ExceptionRequest : may_reference
  Policy ||--o{ ExceptionRequest : drives
```

Entities and owning files:

- `Tenant`
  Schema/model file: `prisma/schema.prisma` in `model Tenant`
  Primary service: `src/services/session-service.ts` because every request is anchored to the active tenant there before business logic fans out.
  **Correction:** the tenant is chosen in `resolveSessionContext()` in `src/lib/auth/session.ts:30`, from `profile.tenantId`. `session-service.ts` only copies `tenant.id` and `tenant.name` into the UI-facing `ViewerSummary` (`session-service.ts:19-20`). No code creates, edits or lists tenants.
- `User`
  Schema/model file: `prisma/schema.prisma` in `model User`
  Primary service: `src/services/session-service.ts` because `toViewerSummary()` turns raw user/session state into the UI-safe viewer contract.
- `Membership`
  Schema/model file: `prisma/schema.prisma` in `model Membership`
  Primary service: `src/lib/auth/permissions.ts` because RBAC is evaluated from the tenant membership role inside `hasPermission()`.
- `Policy`
  Schema/model file: `prisma/schema.prisma` in `model Policy`
  Primary service: `src/services/policy-service.ts` via `listPoliciesForViewer()` and `createPolicyWithInitialVersion()`.
- `PolicyVersion`
  Schema/model file: `prisma/schema.prisma` in `model PolicyVersion`
  Primary service: `src/services/policy-service.ts` via `publishPolicyVersion()`.
- `Acknowledgment`
  Schema/model file: `prisma/schema.prisma` in `model Acknowledgment`
  Primary service: `src/services/acknowledgment-service.ts` via `listAcknowledgmentsForViewer()` and `acknowledgePolicy()`.
- `ExceptionRequest`
  Schema/model file: `prisma/schema.prisma` in `model ExceptionRequest`
  Primary service: `src/services/exception-service.ts` via `requestException()` and `reviewException()`.
- `AuditLog`
  Schema/model file: `prisma/schema.prisma` in `model AuditLog`
  Primary service: audit writes are emitted by `src/services/policy-service.ts`, `src/services/acknowledgment-service.ts`, and `src/services/exception-service.ts`, while read access is assembled in `src/services/dashboard-service.ts`.

Relationship notes:

- `Policy` and `PolicyVersion` are separate because legal/compliance products need historical versions, not mutable single records. The current version pointer is tracked on `Policy.currentVersionId` in `prisma/schema.prisma` and updated in `updatePolicyCurrentVersion()` inside `src/repositories/policy-repository.ts`.
- `Acknowledgment` belongs to both `Policy` and `PolicyVersion` so reports can answer either “which policy?” or “which exact published text?” That fan-out is created in `publishPolicyVersion()` in `src/services/policy-service.ts`.
- `ExceptionRequest` points back to `Acknowledgment` because exceptions are requests against a specific obligation, not against the policy in the abstract. The state transition lives in `reviewException()` in `src/services/exception-service.ts`.

## Two copies of the model

The model is written twice: as TypeScript types in `src/types/domain.ts` (what the running code uses) and as Prisma models in `prisma/schema.prisma` (what a database would use). They match field for field, with these differences:

| Topic | `src/types/domain.ts` (runtime) | `prisma/schema.prisma` (not used at runtime) |
| --- | --- | --- |
| Dates | ISO strings, for example `dueAt: string` (`domain.ts:100`) | `DateTime` (`schema.prisma:136`) |
| `Tenant`, `User` back-relations | none | arrays such as `Tenant.memberships` (`schema.prisma:49-54`) |
| `User.createdAt` | not present (`domain.ts:43-48`) | `@default(now())` (`schema.prisma:69`) |
| `Membership.createdAt` | not present | present (`schema.prisma:80`) |
| Uniqueness | nothing; the services check by hand | `User.email`, `Membership(tenantId, userId)`, `Policy(tenantId, key)`, `PolicyVersion(policyId, versionNumber)`, `ExceptionRequest.acknowledgmentId` |
| `SessionProfile` | a real type and table (`domain.ts:57-63`) | not modeled; it is a demo-only concept |

The mock store has no unique indexes, so all uniqueness rules are only as strong as the service code that checks them (see the invariants table below).

## Entities in detail

Field lists are from `src/types/domain.ts`. "Written by" names the only functions that create or change the record.

### Policy (`domain.ts:65-75`)

| Field | Notes |
| --- | --- |
| `key` | Uppercase letters, digits and dashes, 3-40 chars (`src/lib/validation/policy-schemas.ts:22-26`). Unique per tenant by service check (`policy-service.ts:133-135`). |
| `ownerMembershipId` | Set to the creator's membership (`policy-service.ts:139`). Shown as `ownerName` in the list. Never changes. |
| `currentVersionId` | `null` for a moment during creation (`policy-service.ts:143`), then set by `updatePolicyCurrentVersion()` (`policy-repository.ts:53-67`). |
| `updatedAt` | Bumped only when the current version changes (`policy-repository.ts:65`). Title and category can never be edited; there is no update route. |

Written by: `createPolicy()` (`policy-repository.ts:40-51`) and `updatePolicyCurrentVersion()`.

### PolicyVersion (`domain.ts:77-91`)

| Field | Notes |
| --- | --- |
| `versionNumber` | `max(existing) + 1`, or `1` for the first (`policy-service.ts:182-186`). Computed from all versions of the policy, so gaps cannot appear. |
| `status` | Created as `PUBLISHED` (`policy-service.ts:198`). The previous current version is set to `ARCHIVED` (`policy-repository.ts:83-103`). `DRAFT` is never used. |
| `requiredRoles` | 1-4 unique org roles (`policy-schemas.ts:12-15`); the service also de-duplicates assignees by user (`policy-service.ts:189-190`). |
| `ackWindowDays` | 1-60 (`policy-schemas.ts:32`). Used once, to compute `dueAt`. |
| `effectiveAt` | An ISO datetime that is a real calendar date (`policy-schemas.ts:17-19`), past or future. Nothing stops a version that is already "effective" in the past, which makes its acknowledgments due immediately or already late. |
| `publishedAt` | `new Date()` at publish time (`policy-service.ts:204`). |

Written by: `createPolicyVersion()` and `archiveCurrentPolicyVersion()` in `policy-repository.ts`.

### Acknowledgment (`domain.ts:93-104`)

One obligation for one user to accept one policy version.

| Field | Notes |
| --- | --- |
| `dueAt` | `addDays(effectiveAt, ackWindowDays)` (`policy-service.ts:188`, computed once before any write; `src/lib/utils/date.ts:8-14`). Worked example: effective `2026-05-01T09:00Z` with 7 days gives `2026-05-08T09:00Z` (probe P8). In this repository `addDays()` throws `RangeError` for an invalid date or an offset outside 0-366 (`date.ts:10-11`). |
| `status` | See the state machine below. |
| `acknowledgedAt` | Set to now on every acknowledge call (`acknowledgment-service.ts:83`), including repeats. |
| `exceptionId` | Set when an exception is requested (`exception-service.ts:120-122`). Never cleared. |

Written by: `createAcknowledgment()` and `updateAcknowledgment()` in `acknowledgment-repository.ts`.

### ExceptionRequest (`domain.ts:106-120`)

| Field | Notes |
| --- | --- |
| `reason` | 5-120 chars (`src/lib/validation/exception-schemas.ts:12`). |
| `businessJustification` | 20-600 chars (`exception-schemas.ts:13`). |
| `policyId`, `policyVersionId` | Copied from the acknowledgment at request time (`exception-service.ts:109-110`). |
| `reviewerUserId`, `decisionNote`, `reviewedAt` | Set once by `reviewException()` (`exception-service.ts:176-181`). `decisionNote` must be 8-240 chars (`exception-schemas.ts:18`). |

### AuditLog (`domain.ts:122-131`)

Append-only in practice: the repository has `createAuditLog()` and `listAuditLogsByTenant()` and nothing else (`audit-log-repository.ts`). Actions written by the code:

| Action | Written at | `details` |
| --- | --- | --- |
| `policy.created` | `policy-service.ts:154-161` | `{ key, initialVersionId }` |
| `policy.version.published` | `policy-service.ts:223-234` | `{ policyId, versionNumber, assigneeCount }` |
| `acknowledgment.completed` | `acknowledgment-service.ts:86-93` | `{ note, status }` |
| `exception.requested` | `exception-service.ts:124-131` | `{ acknowledgmentId }` |
| `exception.approved` / `exception.rejected` | `exception-service.ts:190-197` | `{ acknowledgmentId, decisionNote }` |

Creating a policy writes two entries, `policy.version.published` first and then `policy.created`, because the publish runs inside the create (`policy-service.ts:146-161`). Session switches are not audited.

## State machines

### Exception request

```text
           requestException()
 (none) ----------------------> PENDING
                                  |  reviewException(APPROVED)  -> APPROVED  (linked ack -> EXEMPTED)
                                  |  reviewException(REJECTED)  -> REJECTED  (linked ack unchanged)
 APPROVED / REJECTED --- any review ---> 409 INVALID_EXCEPTION_TRANSITION
```

The guard is `record.status !== "PENDING"` at `exception-service.ts:152-158`. Probes P2, P3 and P4 in testing-rationale pin both outcomes.

### Acknowledgment

What the code actually allows (by reading; probes P2, P5, P5b, P5c, P12):

| From | Event | To | Guard |
| --- | --- | --- | --- |
| (none) | version published and the user's role is targeted | `PENDING` | `policy-service.ts:188-221` |
| `PENDING` | user acknowledges | `ACKNOWLEDGED` | owner check only |
| `OVERDUE` | user acknowledges | `ACKNOWLEDGED` | owner check only |
| `ACKNOWLEDGED` | user acknowledges again | `ACKNOWLEDGED`, `acknowledgedAt` overwritten, another audit entry | **none** |
| any except `EXEMPTED` | linked exception approved | `EXEMPTED` | `exception-service.ts:184-188` |
| `ACKNOWLEDGED` | linked exception approved | `EXEMPTED` (keeps `acknowledgedAt`) | **none** |
| `EXEMPTED` | user acknowledges | rejected `409 ACKNOWLEDGMENT_EXEMPTED` | `acknowledgment-service.ts:75-77` |
| `PENDING` | due date passes | stays `PENDING` | **nothing computes `OVERDUE`** |

### Policy version

`PUBLISHED` -> `ARCHIVED` when a newer version is published. That is the only transition. There is no un-publish and no draft.

## Seed data at a glance

From `src/lib/mock/seed-data.ts`. Useful when you read a test and want to know the starting state.

| Acknowledgment | Tenant | User | Version | Status | Due |
| --- | --- | --- | --- | --- | --- |
| `ack-erin-code-conduct-v2` | Acme | Erin (employee) | Code of Conduct v2 | `PENDING` | 2026-04-08 |
| `ack-mara-code-conduct-v2` | Acme | Mara (manager) | Code of Conduct v2 | `ACKNOWLEDGED` | 2026-04-01 |
| `ack-olivia-code-conduct-v2` | Acme | Olivia (owner) | Code of Conduct v2 | `ACKNOWLEDGED` | 2026-04-01 |
| `ack-erin-security-v1` | Acme | Erin | Security Access v1 | `OVERDUE`, has `exception-erin-security` | 2026-04-05 |
| `ack-mara-security-v1` | Acme | Mara | Security Access v1 | `ACKNOWLEDGED` | 2026-04-06 |
| `ack-felix-remote-v1` | Globex | Felix (employee) | Remote Work v1 | `PENDING` | 2026-04-10 |

There is one exception request (`exception-erin-security`, `PENDING`) and three audit entries (two Acme, one Globex). Aaron (auditor) has no acknowledgments. `version-code-conduct-v1` is `ARCHIVED` and has no acknowledgments. The seed's reference time is `2026-04-07T15:00:00Z` (`seed-data.ts:20`). Erin's code-of-conduct acknowledgment was due the next day, so it is the natural "due soon" example. Every seeded due date is now in the past, yet only the one the seed marked `OVERDUE` shows as overdue.

## Invariants and who enforces them

| Invariant | Enforced by | Strength |
| --- | --- | --- |
| A policy key is unique per tenant | `findPolicyByKey()` check, `policy-service.ts:133-135` (by reading; probe P11) | Service check only in the mock; DB unique in Prisma |
| One exception request per acknowledgment | `findExceptionByAcknowledgment()` check, `exception-service.ts:103-105` (by reading; probe P3) | Same |
| Exactly one `PUBLISHED` version per policy | archive-then-create in `publishPolicyVersion()` | Not atomic; nothing in the schema enforces it |
| A version number is unique per policy | `max + 1` computation | Prisma has `@@unique([policyId, versionNumber])`; the mock has nothing |
| One acknowledgment per (version, user) | nothing | Neither the mock nor Prisma enforces it. It holds today only because each version is published once. |
| `Acknowledgment.exceptionId` and `ExceptionRequest.acknowledgmentId` point at each other | both written in `requestException()` (`exception-service.ts:107-122`) | Two writes inside one `withMockTransaction()`; Prisma keeps both columns, so the link is stored twice. |
| Records of tenant A are never visible to tenant B | repository filters plus the 404 behavior (by reading; probe P6) | Good |

## Findings

Every finding below is by reading; probe ids point at tests in [testing-rationale.md](../learning/testing-rationale.md#probes-and-expected-results).

### 1. `OVERDUE` is never computed

- Evidence: no code assigns `"OVERDUE"`. A search finds it only in `src/types/domain.ts:29`, the seed (`seed-data.ts:240`), report and dashboard filters, and the UI. `isPast()` (`src/lib/utils/date.ts:16-18`) is never called.
- Effect: Felix's acknowledgment was due `2026-04-10` and is still `PENDING` (by reading; probe P12). The "Overdue" tiles on the dashboard and report only ever count seed data.
- Fix sketch: compute status on read (`status === "PENDING" && isPast(dueAt) ? "OVERDUE" : status`) inside `listAcknowledgmentsForViewer()` and the report, or run a sweep before reads. Computing on read keeps the stored data honest.

### 2. Publishing a new version leaves old obligations open

- Evidence: `publishPolicyVersion()` archives the old version (`policy-service.ts:192`) and creates new acknowledgments (`policy-service.ts:188-221`), but never touches the old version's acknowledgments.
- Effect: after publishing Code of Conduct v3, Erin has two `PENDING` rows, one for v2 and one for v3 (by reading; probe P8). The report's completion rate uses all tenant acknowledgments as its denominator (`report-service.ts:60-63`), so it drops from 60.0 to 42.9 just because a version was published.
- Fix sketch: in the same publish step, mark open acknowledgments of the archived version as superseded (a new status) or delete them, and compute completion only over current versions.

### 3. A rejected exception blocks any new request forever

- Evidence: rejection does not clear `Acknowledgment.exceptionId` (`exception-service.ts:184-188` only handles approval), and `requestException()` refuses if any request exists for the acknowledgment, whatever its status (`exception-service.ts:103-105`).
- Effect: after rejection, Erin gets `409 EXCEPTION_EXISTS` for the same obligation, even with new facts (by reading; probe P3). The UI still offers that acknowledgment in the request form, because it filters only on `PENDING`/`OVERDUE` (`src/components/exceptions/exceptions-screen.tsx:62`).
- Fix sketch: decide the rule explicitly. If re-requests are allowed, check only for a `PENDING` request. If not, hide acknowledgments with an `exceptionId` in the UI and say why.

### 4. Acknowledging is now idempotent and exceptions require an open obligation

- Evidence: `acknowledgePolicy()` blocks `EXEMPTED` (`acknowledgment-service.ts:75-77`) and returns the record unchanged when it is already `ACKNOWLEDGED` (`:79`), without a second audit entry. `requestException()` and `reviewException()` refuse with `409 EXCEPTION_NOT_ELIGIBLE` unless the acknowledgment is `PENDING` or `OVERDUE` for the current published version (`exception-service.ts:96-101`, `:167-171`).
- Effect: the earlier problems (overwritten `acknowledgedAt`, exception requests on completed obligations, approval downgrading `ACKNOWLEDGED` to `EXEMPTED`) are closed; `src/tests/workflow-atomicity.test.ts:75-88` pins them. Remaining gap: an employee can still acknowledge while her own exception is pending, after which that exception fails the `PENDING`/`OVERDUE` eligibility check and can never be reviewed.
- Fix sketch: when an acknowledgment completes, close any pending exception for it in the same transaction, or refuse acknowledgment while an exception is pending.

### 5. Report numbers mix scopes

All derived by reading `getComplianceReport()` against the seed data (probes P7, P8 describe the tests):

| Field | Computed from | Note |
| --- | --- | --- |
| `overview.totalPolicies` | all tenant policies (`report-service.ts:71`) | Not the viewer-visible list used for `byPolicy` |
| `overview.publishedPolicies` | count of **versions** with status `PUBLISHED` (`report-service.ts:72`) | Correct only while each policy has exactly one published version |
| `overview.acknowledgmentCompletionRate` | (`ACKNOWLEDGED` + `EXEMPTED`) / all tenant acknowledgments, including archived versions (`report-service.ts:60-63`) | 60.0 on the seed |
| `overview.approvedExceptions` | all tenant requests | |
| `overview.pendingExceptions` | viewer-scoped list (`report-service.ts:34-36`) | Mixed with tenant-wide fields above |
| `overdueAcknowledgments` (top-level list) | **all** visible acknowledgments unless `includeOverdueOnly=true` (`report-service.ts:57-58`) | The name says "overdue"; without the filter it holds 5 rows, only 1 overdue |
| `profiles` | always `[]` (`report-service.ts:68`) | The route then overwrites it with the real list (`src/app/api/reports/compliance/route.ts:22`) |

- Fix sketch: pick one scope per report (current versions, viewer-visible policies), rename the list to `acknowledgments` or always filter, and count published policies by `currentVersionStatus`.

### 6. The UI always targets the same two roles

- Evidence: both the create form and the publish form hard-code `requiredRoles: ["EMPLOYEE", "COMPLIANCE_MANAGER"]` (`src/components/policies/policies-screen.tsx:62,154`).
- Effect: policies created from the UI never assign obligations to `ORG_OWNER` or `AUDITOR`. After publishing v3 of Code of Conduct, Olivia no longer has an open obligation, although v1 and v2 targeted her (by reading; probe P8: `assignedCount` is 2). The API accepts any roles; only the UI is limited.
- Fix sketch: add a role multi-select to both forms.

### 7. Obligations assigned to roles that may not complete them

- Evidence: versions can target `ORG_OWNER`, `COMPLIANCE_MANAGER` and `AUDITOR` (`policy-schemas.ts:12-15`), but only `EMPLOYEE` and `PLATFORM_ADMIN` have `acknowledgment:acknowledge:self` (`src/lib/auth/permissions.ts:48-54,65`).
- Effect: Mara's obligation for v3 can never be completed by her (by reading; the 403 is the `requirePermission()` at `acknowledgment-service.ts:61`). The dashboard also hides the acknowledge button for non-employees (`dashboard-screen.tsx:116`). The seed's `ACKNOWLEDGED` rows for Mara and Olivia could not have been produced by this code.
- Fix sketch: either give every targetable role `acknowledgment:acknowledge:self`, or restrict `requiredRoles` to roles that can acknowledge.

## Exercises

1. **Question:** Mara publishes Security Access v2 with `requiredRoles: ["EMPLOYEE"]`. How many acknowledgments does the tenant have afterwards, and what is the completion rate? **Answer:** 5 seed + 1 new (Erin) = 6. Completed: 3 `ACKNOWLEDGED`, 0 `EXEMPTED`, so 3 / 6 = 50.0.
2. **Question:** Erin's exception is approved. Which two records change, and what is written to the audit log? **Answer:** the exception becomes `APPROVED` with a reviewer and note; `ack-erin-security-v1` becomes `EXEMPTED`. One entry, `exception.approved`.
3. **Question:** why can a version's `dueAt` be earlier than the acknowledgment's `createdAt`? **Answer:** `dueAt` is computed from the client-supplied `effectiveAt` (`policy-service.ts:188`), and nothing requires `effectiveAt` to be in the future.
4. **Question:** where would you add a database constraint to make "one acknowledgment per user per version" true? **Answer:** `@@unique([policyVersionId, userId])` on `model Acknowledgment` in `prisma/schema.prisma:129-145`. The mock would still need a service check.
