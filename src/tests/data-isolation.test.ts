/**
 * What this file does: Verifies that tenant-scoped policy reads do not leak data across organizations.
 * What calls it: `npm test` via Node's test runner and `tsx`.
 * What it calls: Session resolution, mock reset, and `listPoliciesForViewer()`.
 * Junior pitfall: Testing only direct repository helpers and missing the user-visible service behavior where leaks usually show up.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { resolveSessionContext } from "@/lib/auth/session";
import { resetMockDb } from "@/lib/mock/mock-db";
import { listPoliciesForViewer } from "@/services/policy-service";

test.beforeEach(() => {
  resetMockDb();
});

test("globex viewer cannot see acme policies", () => {
  // This is worth testing because cross-tenant exposure is one of the highest-severity bugs in multi-tenant SaaS products.
  // It catches the production bug where a missing tenant filter returns another customer's policy inventory.
  const globexSession = resolveSessionContext("profile-globex-compliance");

  const policies = listPoliciesForViewer(globexSession);

  assert.deepEqual(
    policies.map((policy) => policy.policyId),
    ["policy-globex-remote"],
  );
});
