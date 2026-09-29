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
  .max(4).refine(roles => new Set(roles).size === roles.length, "Target roles must be unique.");

const effectiveDateSchema = z.string().datetime().refine(value =>
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value.slice(0, 10),
  "An actual calendar date is required.");

export const createPolicySchema = z.object({
  key: z
    .string()
    .min(3)
    .max(40)
    .regex(/^[A-Z0-9-]+$/, "Use uppercase letters, numbers, and dashes only."),
  title: z.string().trim().min(3).max(120),
  category: z.string().trim().min(3).max(60),
  changeSummary: z.string().trim().min(10).max(240),
  bodyMarkdown: z.string().trim().min(30),
  requiredRoles: requiredRolesSchema,
  ackWindowDays: z.number().int().min(1).max(60),
  effectiveAt: effectiveDateSchema,
});

export const publishPolicyVersionSchema = z.object({
  changeSummary: z.string().trim().min(10).max(240),
  bodyMarkdown: z.string().trim().min(30),
  requiredRoles: requiredRolesSchema,
  ackWindowDays: z.number().int().min(1).max(60),
  effectiveAt: effectiveDateSchema,
});

// ⚠️ SENIOR NOTE: `requiredRoles` is validated here because the service assumes it can create one acknowledgment per matching membership.
