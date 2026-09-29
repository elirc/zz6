# Architecture Overview

Policy Ledger is a multi-tenant compliance portal built as a Next.js App Router application with a mock-backed service layer and a real Prisma/PostgreSQL schema. The runtime path is intentionally explicit: route handlers in `src/app/api/**/route.ts` resolve the active session with `getSessionContext()` from `src/lib/auth/session.ts`, validate input with Zod schemas in `src/lib/validation/*.ts`, call business logic in `src/services/*.ts`, and persist through tenant-scoped repositories in `src/repositories/*.ts`.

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
