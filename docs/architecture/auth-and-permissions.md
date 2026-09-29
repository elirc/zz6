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
