/**
 * What this file does: Validates acknowledgment mutation payloads.
 * What calls it: `src/app/api/acknowledgments/[acknowledgmentId]/route.ts`.
 * What it calls: Zod only.
 * Junior pitfall: Assuming "acknowledge" is body-less and then having nowhere to add a confirmation note later without breaking the API.
 */

import { z } from "zod";

export const acknowledgePolicySchema = z.object({
  note: z.string().max(240).optional(),
});
