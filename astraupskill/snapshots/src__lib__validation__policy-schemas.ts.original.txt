/**
 * What this file does: Validates policy creation and version publication payloads at the API boundary.
 * What calls it: Policy route handlers before they invoke the service layer.
 * What it calls: Zod and the role enums from `src/types/domain.ts`.
 * Junior pitfall: Validating only scalar fields and forgetting cross-field rules like "you cannot publish without target roles".
 */

import { z } from "zod";

import { orgRoles } from "@/types/domain";

const requiredRolesSchema = z
  .array(z.enum(orgRoles))
  .min(1, "At least one org role must be targeted.")
  .max(4);

export const createPolicySchema = z.object({
  key: z
    .string()
    .min(3)
    .max(40)
    .regex(/^[A-Z0-9-]+$/, "Use uppercase letters, numbers, and dashes only."),
  title: z.string().min(3).max(120),
  category: z.string().min(3).max(60),
  changeSummary: z.string().min(10).max(240),
  bodyMarkdown: z.string().min(30),
  requiredRoles: requiredRolesSchema,
  ackWindowDays: z.number().int().min(1).max(60),
  effectiveAt: z.string().datetime(),
});

export const publishPolicyVersionSchema = z.object({
  changeSummary: z.string().min(10).max(240),
  bodyMarkdown: z.string().min(30),
  requiredRoles: requiredRolesSchema,
  ackWindowDays: z.number().int().min(1).max(60),
  effectiveAt: z.string().datetime(),
});

// ⚠️ SENIOR NOTE: `requiredRoles` is validated here because the service assumes it can create one acknowledgment per matching membership.
