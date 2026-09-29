/**
 * What this file does: Defines the permission vocabulary and maps roles to capabilities in one reviewable place.
 * What calls it: `src/lib/auth/session.ts` and every service that gates business operations with `requirePermission()`.
 * What it calls: Domain role types from `src/types/domain.ts` and `AppError` for rejection paths.
 * Junior pitfall: Sprinkling raw role comparisons throughout routes and React components until policy changes become unreviewable.
 */

import { AppError } from "@/lib/errors/app-error";
import type { OrgRole, PlatformRole, SessionContext } from "@/types/domain";

export const permissions = [
  "policy:read",
  "policy:create",
  "policy:publish",
  "acknowledgment:read:self",
  "acknowledgment:read:tenant",
  "acknowledgment:acknowledge:self",
  "exception:request:self",
  "exception:review",
  "report:read",
  "session:switch",
  "audit:read",
] as const;

export type Permission = (typeof permissions)[number];

const orgRolePermissions: Record<OrgRole, Permission[]> = {
  ORG_OWNER: [
    "policy:read",
    "policy:create",
    "policy:publish",
    "acknowledgment:read:tenant",
    "exception:review",
    "report:read",
    "audit:read",
    "session:switch",
  ],
  COMPLIANCE_MANAGER: [
    "policy:read",
    "policy:create",
    "policy:publish",
    "acknowledgment:read:tenant",
    "exception:review",
    "report:read",
    "audit:read",
    "session:switch",
  ],
  EMPLOYEE: [
    "policy:read",
    "acknowledgment:read:self",
    "acknowledgment:acknowledge:self",
    "exception:request:self",
    "session:switch",
  ],
  AUDITOR: [
    "policy:read",
    "acknowledgment:read:tenant",
    "report:read",
    "audit:read",
    "session:switch",
  ],
};

const platformRolePermissions: Record<PlatformRole, Permission[]> = {
  PLATFORM_ADMIN: [...permissions],
  NONE: [],
};

export function hasPermission(session: SessionContext, permission: Permission): boolean {
  if (platformRolePermissions[session.user.platformRole].includes(permission)) {
    return true;
  }

  if (!session.membership) {
    return false;
  }

  return orgRolePermissions[session.membership.role].includes(permission);
}

export function requirePermission(session: SessionContext, permission: Permission): void {
  if (!hasPermission(session, permission)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      `Viewer ${session.user.fullName} does not have permission ${permission}.`,
    );
  }

  // ⚠️ SENIOR NOTE: Permission success is not enough by itself. Services still need resource-level ownership checks for self-scoped actions.
}
