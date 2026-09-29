/**
 * What this file does: Verifies that exception review transitions only allow review from the pending state.
 * What calls it: `npm test` via Node's test runner and `tsx`.
 * What it calls: Session resolution, mock reset, and `reviewException()`.
 * Junior pitfall: Treating state changes as unconstrained field updates instead of guarded transitions.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { resolveSessionContext } from "@/lib/auth/session";
import { AppError } from "@/lib/errors/app-error";
import { resetMockDb } from "@/lib/mock/mock-db";
import { reviewException } from "@/services/exception-service";

test.beforeEach(() => {
  resetMockDb();
});

test("reviewing an already-decided exception is rejected", () => {
  // This is worth testing because state machines fail quietly when engineers allow repeated transitions on already-reviewed work.
  // It catches the production bug where reviewers can overwrite approval history and scramble audit evidence.
  const reviewerSession = resolveSessionContext("profile-acme-compliance");

  reviewException(reviewerSession, "exception-erin-security", {
    decision: "REJECTED",
    decisionNote: "Token replacement is already available.",
  });

  assert.throws(
    () =>
      reviewException(reviewerSession, "exception-erin-security", {
        decision: "APPROVED",
        decisionNote: "Second pass should not be allowed.",
      }),
    (error) =>
      error instanceof AppError &&
      error.statusCode === 409 &&
      error.code === "INVALID_EXCEPTION_TRANSITION",
  );
});
