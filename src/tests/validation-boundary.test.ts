/**
 * What this file does: Verifies that invalid policy payloads fail at the Zod boundary before hitting service logic.
 * What calls it: `npm test` via Node's test runner and `tsx`.
 * What it calls: `createPolicySchema`.
 * Junior pitfall: Assuming input validation is "just UI work" and never pinning it down with backend tests.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { createPolicySchema } from "@/lib/validation/policy-schemas";

test("policy schema rejects lowercase keys and too-short body text", () => {
  // This is worth testing because malformed payloads are routine in real systems, especially from scripts or stale clients.
  // It catches the production bug where downstream services trust invalid identifiers and unreviewable short policy content.
  const result = createPolicySchema.safeParse({
    key: "bad-key",
    title: "Badge Rules",
    category: "Security",
    changeSummary: "Adds a badge rule for entry points.",
    bodyMarkdown: "Too short",
    requiredRoles: ["EMPLOYEE"],
    ackWindowDays: 7,
    effectiveAt: new Date("2026-04-09T09:00:00.000Z").toISOString(),
  });

  assert.equal(result.success, false);
});
