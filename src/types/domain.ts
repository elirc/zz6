/**
 * What this file does: Defines the core domain types and enums shared by services, repositories, routes, and UI.
 * What calls it: Almost every non-boilerplate file in `src/services`, `src/repositories`, `src/lib/auth`, and `src/app/api`.
 * What it calls: Nothing; this file is intentionally dependency-light so the domain vocabulary stays reusable.
 * Junior pitfall: Mixing API-specific view models into the core domain types and making backend rules harder to reuse.
 */

export const platformRoles = ["PLATFORM_ADMIN", "NONE"] as const;
export type PlatformRole = (typeof platformRoles)[number];

export const orgRoles = [
  "ORG_OWNER",
  "COMPLIANCE_MANAGER",
  "EMPLOYEE",
  "AUDITOR",
] as const;
export type OrgRole = (typeof orgRoles)[number];

export const policyVersionStatuses = [
  "DRAFT",
  "PUBLISHED",
  "ARCHIVED",
] as const;
export type PolicyVersionStatus = (typeof policyVersionStatuses)[number];

export const acknowledgmentStatuses = [
  "PENDING",
  "ACKNOWLEDGED",
  "OVERDUE",
  "EXEMPTED",
] as const;
export type AcknowledgmentStatus = (typeof acknowledgmentStatuses)[number];

export const exceptionStatuses = ["PENDING", "APPROVED", "REJECTED"] as const;
export type ExceptionStatus = (typeof exceptionStatuses)[number];

export type Tenant = {
  id: string;
  name: string;
  createdAt: string;
};

export type User = {
  id: string;
  fullName: string;
  email: string;
  platformRole: PlatformRole;
};

export type Membership = {
  id: string;
  tenantId: string;
  userId: string;
  role: OrgRole;
};

export type SessionProfile = {
  id: string;
  label: string;
  description: string;
  tenantId: string;
  userId: string;
};

export type Policy = {
  id: string;
  tenantId: string;
  ownerMembershipId: string;
  key: string;
  title: string;
  category: string;
  currentVersionId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PolicyVersion = {
  id: string;
  tenantId: string;
  policyId: string;
  versionNumber: number;
  status: PolicyVersionStatus;
  changeSummary: string;
  bodyMarkdown: string;
  requiredRoles: OrgRole[];
  ackWindowDays: number;
  effectiveAt: string;
  publishedAt: string | null;
  createdByUserId: string;
  createdAt: string;
};

export type Acknowledgment = {
  id: string;
  tenantId: string;
  policyId: string;
  policyVersionId: string;
  userId: string;
  status: AcknowledgmentStatus;
  dueAt: string;
  acknowledgedAt: string | null;
  exceptionId: string | null;
  createdAt: string;
};

export type ExceptionRequest = {
  id: string;
  tenantId: string;
  policyId: string;
  policyVersionId: string;
  acknowledgmentId: string;
  requesterUserId: string;
  reviewerUserId: string | null;
  status: ExceptionStatus;
  reason: string;
  businessJustification: string;
  decisionNote: string | null;
  requestedAt: string;
  reviewedAt: string | null;
};

export type AuditLog = {
  id: string;
  tenantId: string;
  actorUserId: string;
  entityType: string;
  entityId: string;
  action: string;
  details: Record<string, unknown>;
  occurredAt: string;
};

export type SessionContext = {
  profile: SessionProfile;
  tenant: Tenant;
  user: User;
  membership: Membership | null;
};
