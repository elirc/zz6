/**
 * What this file does: Handles the employee acknowledgment mutation.
 * What calls it: Dashboard acknowledgment action.
 * What it calls: Session resolution, Zod validation, and `acknowledgePolicy()`.
 * Junior pitfall: Assuming the acknowledgment ID alone is enough authorization and forgetting the self-ownership check in the service.
 */

import { getSessionContext } from "@/lib/auth/session";
import { handleRouteError, jsonOk, parseJson } from "@/lib/http/api";
import { acknowledgePolicySchema } from "@/lib/validation/acknowledgment-schemas";
import { acknowledgePolicy } from "@/services/acknowledgment-service";

type RouteContext = {
  params: Promise<{ acknowledgmentId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await getSessionContext();
    const { acknowledgmentId } = await context.params;
    const input = acknowledgePolicySchema.parse(await parseJson(request));
    return jsonOk(acknowledgePolicy(session, acknowledgmentId, input.note));
  } catch (error) {
    return handleRouteError(error);
  }
}
