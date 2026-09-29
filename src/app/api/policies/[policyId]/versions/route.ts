/**
 * What this file does: Publishes a new version for an existing policy.
 * What calls it: `usePublishPolicyVersion()` from the policy screen.
 * What it calls: Session resolution, Zod validation, and `publishPolicyVersion()`.
 * Junior pitfall: Trusting the UI's displayed policy version and skipping the server-side lookup that determines the real next version number.
 */

import { getSessionContext } from "@/lib/auth/session";
import { handleRouteError, jsonCreated, parseJson } from "@/lib/http/api";
import { publishPolicyVersionSchema } from "@/lib/validation/policy-schemas";
import { publishPolicyVersion } from "@/services/policy-service";

type RouteContext = {
  params: Promise<{ policyId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await getSessionContext();
    const { policyId } = await context.params;
    const input = publishPolicyVersionSchema.parse(await parseJson(request));
    return jsonCreated(publishPolicyVersion(session, policyId, input));
  } catch (error) {
    return handleRouteError(error);
  }
}
