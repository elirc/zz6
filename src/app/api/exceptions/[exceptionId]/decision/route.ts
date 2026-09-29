/**
 * What this file does: Handles compliance manager or owner decisions on pending exception requests.
 * What calls it: Review actions from the exception screen.
 * What it calls: Session resolution, Zod validation, and `reviewException()`.
 * Junior pitfall: Accepting "approve" or "reject" from the route without checking the current state of the exception in the service layer.
 */

import { getSessionContext } from "@/lib/auth/session";
import { handleRouteError, jsonOk, parseJson } from "@/lib/http/api";
import { reviewExceptionSchema } from "@/lib/validation/exception-schemas";
import { reviewException } from "@/services/exception-service";

type RouteContext = {
  params: Promise<{ exceptionId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await getSessionContext();
    const { exceptionId } = await context.params;
    const input = reviewExceptionSchema.parse(await parseJson(request));
    return jsonOk(reviewException(session, exceptionId, input));
  } catch (error) {
    return handleRouteError(error);
  }
}
