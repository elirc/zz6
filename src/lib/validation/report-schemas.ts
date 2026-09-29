/**
 * What this file does: Parses compliance report query filters from URL search params.
 * What calls it: `src/app/api/reports/compliance/route.ts`.
 * What it calls: Zod.
 * Junior pitfall: Trusting raw query strings and accidentally comparing `"false"` as truthy inside service logic.
 */

import { z } from "zod";

export const complianceReportQuerySchema = z.object({
  includeOverdueOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});
