/**
 * What this file does: Validates exception-request creation and review decisions.
 * What calls it: Exception route handlers before they touch the service layer.
 * What it calls: Zod.
 * Junior pitfall: Accepting review decisions as arbitrary strings and quietly opening an invalid state machine.
 */

import { z } from "zod";

export const createExceptionRequestSchema = z.object({
  acknowledgmentId: z.string().min(1),
  reason: z.string().min(5).max(120),
  businessJustification: z.string().min(20).max(600),
});

export const reviewExceptionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  decisionNote: z.string().min(8).max(240),
});
