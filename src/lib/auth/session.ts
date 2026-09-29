/**
 * What this file does: Resolves the current demo session from a cookie into a tenant-aware viewer context.
 * What calls it: App layout, route handlers, and any server-side code that needs the authenticated viewer.
 * What it calls: The mock database and Next.js cookies API.
 * Junior pitfall: Treating "logged in" as sufficient and forgetting that every request also needs an active tenant context.
 */

import { AppError } from "@/lib/errors/app-error";
import { getMockDb } from "@/lib/mock/mock-db";
import type { SessionContext, SessionProfile } from "@/types/domain";

export const DEMO_SESSION_COOKIE = "compliance_portal_demo_session";
export const DEFAULT_PROFILE_ID = "profile-acme-compliance";

export async function getSessionContext(): Promise<SessionContext> {
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  const profileId = cookieStore.get(DEMO_SESSION_COOKIE)?.value ?? DEFAULT_PROFILE_ID;
  return resolveSessionContext(profileId);
}

export function resolveSessionContext(profileId: string): SessionContext {
  const db = getMockDb();
  const profile = db.sessionProfiles.find((item) => item.id === profileId);

  if (!profile) {
    throw new AppError(401, "INVALID_SESSION", "The selected demo session profile no longer exists.");
  }

  const tenant = db.tenants.find((item) => item.id === profile.tenantId);
  const user = db.users.find((item) => item.id === profile.userId);

  if (!tenant || !user) {
    throw new AppError(500, "CORRUPT_SESSION", "The demo session could not be resolved.");
  }

  const membership =
    db.memberships.find(
      (item) => item.tenantId === tenant.id && item.userId === user.id,
    ) ?? null;

  if (!membership && user.platformRole !== "PLATFORM_ADMIN") {
    throw new AppError(
      403,
      "MISSING_MEMBERSHIP",
      "Non-platform viewers must have a membership in the active tenant.",
    );
  }

  return { profile, tenant, user, membership };
}

export function listSessionProfiles(): SessionProfile[] {
  return getMockDb().sessionProfiles;
}
