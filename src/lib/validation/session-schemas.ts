/**
 * What this file does: Validates demo session switching requests.
 * What calls it: `src/app/api/session/route.ts`.
 * What it calls: Zod.
 * Junior pitfall: Treating session-switch payloads as harmless because it's "just demo auth" and opening a broken active-tenant context.
 */

import { z } from "zod";

export const switchSessionSchema = z.object({
  profileId: z.string().min(1),
});
