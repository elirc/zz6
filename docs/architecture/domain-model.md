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
