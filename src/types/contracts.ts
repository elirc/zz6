/**
 * What this file does: Defines API-facing contracts and view models so the UI and routes agree on response shapes.
 * What calls it: Route handlers, client hooks, and UI components that render aggregated compliance data.
 * What it calls: The core domain types from `src/types/domain.ts`.
 * Junior pitfall: Returning raw repository records directly and forcing UI files to reconstruct business meaning on the fly.
 */

import type {
  AcknowledgmentStatus,
  ExceptionStatus,
  OrgRole,
  PlatformRole,
  SessionProfile,
} from "@/types/domain";

export type ViewerSummary = {
  userId: string;
  fullName: string;
  email: string;
  platformRole: PlatformRole;
  orgRole: OrgRole | null;
  tenantId: string;
  tenantName: string;
  profileId: string;
};

export type SessionResponse = {
  viewer: ViewerSummary;
  profiles: SessionProfile[];
};

export type PolicyListItem = {
  policyId: string;
  key: string;
  title: string;
  category: string;
  currentVersionId: string | null;
  currentVersionNumber: number | null;
  currentVersionStatus: string | null;
  requiredRoles: OrgRole[];
  ackWindowDays: number | null;
  effectiveAt: string | null;
  publishedAt: string | null;
  ownerName: string;
  employeeStatus: AcknowledgmentStatus | null;
  pendingExceptions: number;
};

export type AcknowledgmentView = {
  acknowledgmentId: string;
  policyTitle: string;
  versionNumber: number;
  status: AcknowledgmentStatus;
  dueAt: string;
  acknowledgedAt: string | null;
  exceptionId: string | null;
};

export type ExceptionView = {
  exceptionId: string;
  policyTitle: string;
  versionNumber: number;
  requesterName: string;
  status: ExceptionStatus;
  reason: string;
  businessJustification: string;
  decisionNote: string | null;
  requestedAt: string;
  reviewedAt: string | null;
};

export type DashboardResponse = {
  viewer: ViewerSummary;
  profiles: SessionProfile[];
  summary: {
    totalPolicies: number;
    dueAcknowledgments: number;
    overdueAcknowledgments: number;
    pendingExceptions: number;
  };
  recentPolicies: PolicyListItem[];
  myAcknowledgments: AcknowledgmentView[];
  recentAuditLogs: {
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    actorName: string;
    occurredAt: string;
  }[];
};

export type PoliciesResponse = {
  viewer: ViewerSummary;
  profiles: SessionProfile[];
  policies: PolicyListItem[];
};

export type ExceptionsResponse = {
  viewer: ViewerSummary;
  profiles: SessionProfile[];
  exceptions: ExceptionView[];
};

export type ComplianceReportResponse = {
  viewer: ViewerSummary;
  profiles: SessionProfile[];
  generatedAt: string;
  overview: {
    totalPolicies: number;
    publishedPolicies: number;
    acknowledgmentCompletionRate: number;
    overdueAcknowledgments: number;
    approvedExceptions: number;
    pendingExceptions: number;
  };
  byPolicy: {
    policyId: string;
    title: string;
    versionNumber: number;
    assignedCount: number;
    acknowledgedCount: number;
    overdueCount: number;
    exemptedCount: number;
  }[];
  overdueAcknowledgments: AcknowledgmentView[];
  pendingExceptions: ExceptionView[];
};
