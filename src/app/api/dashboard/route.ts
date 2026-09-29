/**
 * What this file does: Returns the aggregated dashboard payload for the active viewer and tenant.
 * What calls it: `useDashboard()` on the overview page.
 * What it calls: `getSessionContext()` and `getDashboard()`.
 * Junior pitfall: Building dashboards directly from route-local joins instead of delegating to a service that the rest of the app can also reuse.
 */

import { getSessionContext } from "@/lib/auth/session";
import { handleRouteError, jsonOk } from "@/lib/http/api";
import { getDashboard } from "@/services/dashboard-service";

export async function GET() {
  try {
    const session = await getSessionContext();
    return jsonOk(getDashboard(session));
  } catch (error) {
    return handleRouteError(error);
  }
}
