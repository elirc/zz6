/**
 * What this file does: Returns the compliance report for the active tenant, with optional filtering.
 * What calls it: `useComplianceReport()` on the reports page.
 * What it calls: Session resolution, report query validation, and `getComplianceReport()`.
 * Junior pitfall: Reading raw search params inside the service, which makes the validation boundary disappear.
 */

import { getSessionContext, listSessionProfiles } from "@/lib/auth/session";
import { handleRouteError, jsonOk } from "@/lib/http/api";
import { complianceReportQuerySchema } from "@/lib/validation/report-schemas";
import { getComplianceReport } from "@/services/report-service";

export async function GET(request: Request) {
  try {
    const session = await getSessionContext();
    const url = new URL(request.url);
    const query = complianceReportQuerySchema.parse({
      includeOverdueOnly: url.searchParams.get("includeOverdueOnly") ?? undefined,
    });
    return jsonOk({
      ...getComplianceReport(session, query),
      profiles: listSessionProfiles(),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
