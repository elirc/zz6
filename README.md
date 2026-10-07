This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## What this project is

**Policy Ledger** (the name comes from `src/app/layout.tsx:21` and `src/components/layout/app-shell.tsx:38`) is a small multi-tenant compliance portal. It covers five workflows:

| Workflow | Route | Service function |
| --- | --- | --- |
| List and create policies (a policy is created together with version 1) | `GET`/`POST /api/policies` | `listPoliciesForViewer()`, `createPolicyWithInitialVersion()` in `src/services/policy-service.ts:56,118` |
| Publish a new version of a policy (archives the old one, creates new acknowledgments) | `POST /api/policies/[policyId]/versions` | `publishPolicyVersion()` in `src/services/policy-service.ts:167` |
| Employee acknowledges a policy version | `POST /api/acknowledgments/[acknowledgmentId]` | `acknowledgePolicy()` in `src/services/acknowledgment-service.ts:56` |
| Employee requests an exception; a manager approves or rejects it | `GET`/`POST /api/exceptions`, `POST /api/exceptions/[exceptionId]/decision` | `requestException()`, `reviewException()` in `src/services/exception-service.ts:74,124` |
| Dashboard and compliance report | `GET /api/dashboard`, `GET /api/reports/compliance` | `getDashboard()` in `src/services/dashboard-service.ts:19`, `getComplianceReport()` in `src/services/report-service.ts:19` |

There is also a demo "session switcher" (`GET`/`POST /api/session`, `src/app/api/session/route.ts`). There is no login. The active user is whatever profile id sits in the `compliance_portal_demo_session` cookie (`src/lib/auth/session.ts:12`).

The app runs on an in-memory store (`src/lib/mock/mock-db.ts`) seeded from `src/lib/mock/seed-data.ts`. `prisma/schema.prisma` describes the intended PostgreSQL model, but no runtime code imports `@prisma/client`. The store lives on `globalThis` (`src/lib/mock/mock-db.ts:65-72`), so changes survive between requests in one server process and disappear on restart.

### Seeded personas

All seven profiles come from `src/lib/mock/seed-data.ts:46-96`.

| Profile id | User | Tenant | Role |
| --- | --- | --- | --- |
| `profile-platform-acme` | Alice Rowan | Acme Manufacturing | `PLATFORM_ADMIN`, no membership |
| `profile-acme-owner` | Olivia Grant | Acme | `ORG_OWNER` |
| `profile-acme-compliance` | Mara Singh | Acme | `COMPLIANCE_MANAGER` (this is the **default** when no cookie is set) |
| `profile-acme-employee` | Erin Lopez | Acme | `EMPLOYEE` |
| `profile-acme-auditor` | Aaron Moss | Acme | `AUDITOR` |
| `profile-globex-compliance` | Grace Kim | Globex Health | `COMPLIANCE_MANAGER` |
| `profile-globex-employee` | Felix Shah | Globex | `EMPLOYEE` |

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

**Note:** `npm run dev` runs `node node_modules/next/dist/bin/next dev` (`package.json` `scripts.dev`). Every script calls a file inside `node_modules` directly, so you must run `npm install` first. The repo ships with a `package-lock.json`, so `npm` is the package manager the lockfile matches. No `.env` is needed, because nothing reads `DATABASE_URL` at runtime. Only `prisma/schema.prisma:12` mentions it.

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

**Correction:** the pages live under `src/app/`, not `app/`. The overview page is `src/app/page.tsx`, and it only mounts `DashboardScreen` from `src/components/dashboard/dashboard-screen.tsx`. Most real UI code is in `src/components/**`.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

**Correction:** this project does not load Geist. `src/app/layout.tsx:1,9-18` loads `Space_Grotesk` (as `--font-heading`) and `IBM_Plex_Mono` (as `--font-mono`) from `next/font/google`.

## Scripts

From `package.json`:

| Script | Command | Works without `npm install`? |
| --- | --- | --- |
| `dev` / `build` / `start` | `node node_modules/next/dist/bin/next ...` | No |
| `lint` | `eslint .` | No |
| `test` | `node node_modules/tsx/dist/cli.mjs --test src/tests/*.test.ts` | No. `tsx` is needed both to run TypeScript and to resolve the `@/` import alias. |
| `typecheck` | `node node_modules/typescript/bin/tsc --noEmit` | No |
| `prisma:generate` / `prisma:push` | Prisma CLI | No, and not needed for the app to run |

### Running the tests

There are five test files in `src/tests/`: four with one test each, plus `workflow-atomicity.test.ts` with a larger suite (input preflight, rollback, idempotent acknowledgment, exception eligibility, employee dashboard scope). All are written for Node's built-in runner (`node:test` plus `node:assert/strict`). Nothing was run while writing this guide. Reading the repository tells you three things:

- `npm test` calls `node node_modules/tsx/dist/cli.mjs` directly, and no `node_modules/` is committed, so the script cannot start until `npm install` has run.
- Every test file imports through the `@/` alias (`tsconfig.json` maps `"@/*"` to `"./src/*"`). Plain `node --experimental-strip-types` does not read `tsconfig.json` paths, so `tsx` (or a loader that maps `@/` to `src/`) is required.
- Three of the four single-test files import only services, repositories, the mock store and `AppError`; `validation-boundary.test.ts` and `workflow-atomicity.test.ts` import `zod` (the services now import the schemas too, so every service-level test needs `zod` installed in this repository). The service layer has no runtime import of Next.js, which is what makes it easy to probe from tests.

[docs/learning/testing-rationale.md](docs/learning/testing-rationale.md) has the full analysis and a list of probes, each with the result you should expect from reading the code and the seed data.

## Where to read next

| If you want to... | Read |
| --- | --- |
| See the folder map and the route table | [docs/architecture/README.md](docs/architecture/README.md) |
| Understand sessions, roles and which permissions are actually enforced | [docs/architecture/auth-and-permissions.md](docs/architecture/auth-and-permissions.md) |
| Understand the entities, status values and state machines | [docs/architecture/domain-model.md](docs/architecture/domain-model.md) |
| Follow one HTTP request from route to repository, including error codes | [docs/architecture/request-lifecycle.md](docs/architecture/request-lifecycle.md) |
| Read the code in a good order, with exercises | [docs/learning/guided-reading-path.md](docs/learning/guided-reading-path.md) |
| Know what the tests prove and what they miss | [docs/learning/testing-rationale.md](docs/learning/testing-rationale.md) |

## Known issues (short list)

This repository already contains fixes that its sibling `organized-experiment-zz6` lacks: service-level input parsing, a clone-and-restore `withMockTransaction()` around every mutation (`src/lib/mock/mock-db.ts:83-97`), idempotent acknowledgment, exception eligibility checks, an `audit:read` gate on the dashboard feed, and a role-aware pending-exception count. The list below is what remains.

Each item is checked against the code. The detailed write-ups, with fix sketches, are in [auth-and-permissions.md](docs/architecture/auth-and-permissions.md#findings) and [domain-model.md](docs/architecture/domain-model.md#findings).

1. With no cookie, the viewer is the Acme **compliance manager**, a role that can create and publish policies and review exceptions (`src/lib/auth/session.ts:13,18`). A failed session switch also resets the cookie to that profile (`src/app/api/session/route.ts:36-43`).
2. Bad JSON and failed zod validation both return **500**, not 400. `handleRouteError()` only maps `AppError` (`src/lib/http/api.ts:24-47`).
3. One of the eleven permissions is never checked: `session:switch` (`src/lib/auth/permissions.ts:21`). In this repository `acknowledgment:read:self` / `acknowledgment:read:tenant` are enforced in `listAcknowledgmentsForViewer()` (`src/services/acknowledgment-service.ts:24`) and `audit:read` gates the dashboard audit feed (`src/services/dashboard-service.ts:22`).
4. An acknowledgment never becomes `OVERDUE` on its own. Only seed data has that status, and the `isPast()` helper in `src/lib/utils/date.ts:16` is never called.
5. Publishing a new version leaves the old version's `PENDING` acknowledgments open (`src/services/policy-service.ts:167-239`), so employees get two obligations for one policy.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

**Note before deploying:** the in-memory store is per process (`src/lib/mock/mock-db.ts:65-72`). On a serverless platform, each instance has its own copy of the seed data, so writes made on one instance are invisible to the others. Persona switching is also not authentication; see finding 1 above.
