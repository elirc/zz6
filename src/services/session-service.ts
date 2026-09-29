/**
 * What this file does: Converts the raw session context into UI-friendly viewer/session payloads.
 * What calls it: Session and dashboard routes plus the app layout.
 * What it calls: `src/lib/auth/session.ts`.
 * Junior pitfall: Passing raw membership/user objects to the UI and leaking internal fields that were never meant to be rendered.
 */

import { getSessionContext, listSessionProfiles } from "@/lib/auth/session";
import type { ViewerSummary } from "@/types/contracts";
import type { SessionContext } from "@/types/domain";

export function toViewerSummary(session: SessionContext): ViewerSummary {
  return {
    userId: session.user.id,
    fullName: session.user.fullName,
    email: session.user.email,
    platformRole: session.user.platformRole,
    orgRole: session.membership?.role ?? null,
    tenantId: session.tenant.id,
    tenantName: session.tenant.name,
    profileId: session.profile.id,
  };
}

export async function getSessionPayload() {
  const session = await getSessionContext();
  return {
    viewer: toViewerSummary(session),
    profiles: listSessionProfiles(),
  };
}
