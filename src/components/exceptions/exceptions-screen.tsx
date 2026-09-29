"use client";

/**
 * What this file does: Renders exception requests and the reviewer/requester actions around them.
 * What calls it: `src/app/exceptions/page.tsx`.
 * What it calls: Exception query/mutation hooks.
 * Junior pitfall: Making the UI the source of truth for who can approve or reject instead of letting the service enforce it.
 */

import { useState } from "react";

import { useDashboard } from "@/hooks/use-dashboard";
import { useExceptions, useRequestException, useReviewException } from "@/hooks/use-exceptions";
import type { AcknowledgmentView, ExceptionView } from "@/types/contracts";

export function ExceptionsScreen() {
  const exceptions = useExceptions();
  const dashboard = useDashboard();
  const requestException = useRequestException();
  const reviewException = useReviewException();
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});

  if (exceptions.isLoading || dashboard.isLoading) {
    return <div className="glass-panel rounded-[32px] p-10">Loading exceptions...</div>;
  }

  if (exceptions.isError || !exceptions.data || dashboard.isError || !dashboard.data) {
    return (
      <div className="glass-panel rounded-[32px] p-10 text-[var(--danger)]">
        Failed to load exception workspace.
      </div>
    );
  }

  const viewer = exceptions.data.viewer;
  const canReview =
    viewer.platformRole === "PLATFORM_ADMIN" ||
    viewer.orgRole === "ORG_OWNER" ||
    viewer.orgRole === "COMPLIANCE_MANAGER";

  return (
    <div className="space-y-8">
      {viewer.orgRole === "EMPLOYEE" ? (
        <section className="glass-panel rounded-[32px] p-6">
          <p className="eyebrow text-xs text-[var(--muted)]">Request Exception</p>
          <h2 className="mt-2 text-2xl font-semibold">Submit an exception for one of your acknowledgments</h2>
          <form
            className="mt-6 grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              requestException.mutate({
                acknowledgmentId: String(formData.get("acknowledgmentId")),
                reason: String(formData.get("reason")),
                businessJustification: String(formData.get("businessJustification")),
              });
              event.currentTarget.reset();
            }}
          >
            <select name="acknowledgmentId" className="rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-3">
              {dashboard.data.myAcknowledgments
                .filter((item: AcknowledgmentView) => item.status === "PENDING" || item.status === "OVERDUE")
                .map((item: AcknowledgmentView) => (
                  <option key={item.acknowledgmentId} value={item.acknowledgmentId}>
                    {item.policyTitle} · Version {item.versionNumber}
                  </option>
                ))}
            </select>
            <input name="reason" placeholder="Short reason" className="rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-3" />
            <textarea
              name="businessJustification"
              rows={4}
              placeholder="Business justification"
              className="rounded-3xl border border-[var(--line)] bg-white/80 px-4 py-3"
            />
            <button type="submit" className="rounded-full bg-[var(--accent)] px-5 py-3 text-sm font-medium text-white">
              Submit exception
            </button>
          </form>
        </section>
      ) : null}

      <section className="grid gap-4">
        {exceptions.data.exceptions.map((exception: ExceptionView) => (
          <article key={exception.exceptionId} className="glass-panel rounded-[32px] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="eyebrow text-xs text-[var(--muted)]">{exception.requesterName}</p>
                <h3 className="mt-2 text-2xl font-semibold">{exception.policyTitle}</h3>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Version {exception.versionNumber} · {exception.reason}
                </p>
              </div>
              <span className="status-pill" data-tone={exception.status === "PENDING" ? "warning" : exception.status === "APPROVED" ? "success" : "danger"}>
                {exception.status}
              </span>
            </div>

            <p className="mt-4 rounded-3xl bg-white/70 p-4 text-sm leading-7 text-[var(--foreground)]">
              {exception.businessJustification}
            </p>

            {canReview && exception.status === "PENDING" ? (
              <div className="mt-5 space-y-3 rounded-3xl bg-white/70 p-4">
                <textarea
                  value={decisionNotes[exception.exceptionId] ?? ""}
                  onChange={(event) =>
                    setDecisionNotes((current) => ({
                      ...current,
                      [exception.exceptionId]: event.target.value,
                    }))
                  }
                  rows={3}
                  placeholder="Decision note"
                  className="w-full rounded-3xl border border-[var(--line)] bg-white px-4 py-3"
                />
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      reviewException.mutate({
                        exceptionId: exception.exceptionId,
                        decision: "APPROVED",
                        decisionNote:
                          decisionNotes[exception.exceptionId] ??
                          "Approved for temporary exception coverage.",
                      })
                    }
                    className="rounded-full bg-[var(--success)] px-4 py-2 text-sm font-medium text-white"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      reviewException.mutate({
                        exceptionId: exception.exceptionId,
                        decision: "REJECTED",
                        decisionNote:
                          decisionNotes[exception.exceptionId] ??
                          "Rejected because the policy must be acknowledged as written.",
                      })
                    }
                    className="rounded-full bg-[var(--danger)] px-4 py-2 text-sm font-medium text-white"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ) : null}
          </article>
        ))}
      </section>
    </div>
  );
}
