/**
 * What this file does: Verifies that protected policy-authoring actions reject unauthorized roles.
 * What calls it: `npm test` via Node's test runner and `tsx`.
 * What it calls: Session resolution and `createPolicyWithInitialVersion()`.
 * Junior pitfall: Testing only happy-path access and missing the privilege escalation paths that matter most in production.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { resolveSessionContext } from "@/lib/auth/session";
import { AppError } from "@/lib/errors/app-error";
import { resetMockDb } from "@/lib/mock/mock-db";
import { createPolicyWithInitialVersion } from "@/services/policy-service";

test.beforeEach(() => {
  resetMockDb();
});

test("employee cannot create a policy", () => {
  // This is worth testing because policy-authoring rights are a common privilege escalation target in admin-style systems.
  // It catches the production bug where an employee account can mint official policies just by calling the endpoint directly.
  const employeeSession = resolveSessionContext("profile-acme-employee");

  assert.throws(
    () =>
      createPolicyWithInitialVersion(employeeSession, {
        key: "NEW-CONTROL",
        title: "New Control",
        category: "Security",
        changeSummary: "Introduces a new internal control for contractors.",
        bodyMarkdown: "This policy requires every contractor to attest device inventory weekly.",
        requiredRoles: ["EMPLOYEE"],
        ackWindowDays: 5,
        effectiveAt: new Date("2026-04-09T09:00:00.000Z").toISOString(),
      }),
    (error) =>
      error instanceof AppError &&
      error.statusCode === 403 &&
      error.code === "FORBIDDEN",
  );
});
