/**
 * What this file does: Lists exception requests and accepts new employee exception submissions.
 * What calls it: Exception page React Query hooks.
 * What it calls: Session resolution, Zod validation, exception service, and session service.
 * Junior pitfall: Reusing the same route for review decisions and create requests, which usually makes validation and permission branching much harder to follow.
 */

import { getSessionContext, listSessionProfiles } from "@/lib/auth/session";
import { handleRouteError, jsonCreated, jsonOk, parseJson } from "@/lib/http/api";
import { createExceptionRequestSchema } from "@/lib/validation/exception-schemas";
import { listExceptionsForViewer, requestException } from "@/services/exception-service";
import { toViewerSummary } from "@/services/session-service";

export async function GET() {
  try {
    const session = await getSessionContext();
    return jsonOk({
      viewer: toViewerSummary(session),
      profiles: listSessionProfiles(),
      exceptions: listExceptionsForViewer(session),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionContext();
    const input = createExceptionRequestSchema.parse(await parseJson(request));
    return jsonCreated(requestException(session, input));
  } catch (error) {
    return handleRouteError(error);
  }
}
