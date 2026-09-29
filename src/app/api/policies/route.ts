/**
 * What this file does: Lists visible policies and accepts new policy creation requests.
 * What calls it: Policy page React Query hooks.
 * What it calls: Session resolution, Zod validation, policy service, and session service.
 * Junior pitfall: Letting route files become mini-services by placing permission or versioning logic inline here.
 */

import { listSessionProfiles, getSessionContext } from "@/lib/auth/session";
import { handleRouteError, jsonCreated, jsonOk, parseJson } from "@/lib/http/api";
import { createPolicySchema } from "@/lib/validation/policy-schemas";
import { createPolicyWithInitialVersion, listPoliciesForViewer } from "@/services/policy-service";
import { toViewerSummary } from "@/services/session-service";

export async function GET() {
  try {
    const session = await getSessionContext();
    return jsonOk({
      viewer: toViewerSummary(session),
      profiles: listSessionProfiles(),
      policies: listPoliciesForViewer(session),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionContext();
    const input = createPolicySchema.parse(await parseJson(request));
    const result = createPolicyWithInitialVersion(session, input);
    return jsonCreated(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
