/**
 * What this file does: Renders the shared navigation chrome, persona switcher, and page container.
 * What calls it: `src/app/layout.tsx`.
 * What it calls: `SessionSwitcher`.
 * Junior pitfall: Hiding auth context in local state instead of passing it explicitly from the server-rendered layout.
 */

import Link from "next/link";

import { SessionSwitcher } from "@/components/layout/session-switcher";
import type { SessionProfile } from "@/types/domain";
import type { ViewerSummary } from "@/types/contracts";

const navItems = [
  { href: "/", label: "Overview" },
  { href: "/policies", label: "Policies" },
  { href: "/exceptions", label: "Exceptions" },
  { href: "/reports", label: "Reports" },
];

export function AppShell({
  children,
  viewer,
  profiles,
}: {
  children: React.ReactNode;
  viewer: ViewerSummary;
  profiles: SessionProfile[];
}) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--line)] bg-[rgba(255,248,238,0.72)]">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 py-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <p className="eyebrow text-xs text-[var(--muted)]">Compliance Policy and Acknowledgment System</p>
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-[var(--foreground)]">
                Policy Ledger
              </h1>
              <p className="max-w-2xl text-sm leading-6 text-[var(--muted)]">
                Multi-tenant compliance workspace for policy versions, deadlines,
                exception review, and audit-ready reporting.
              </p>
            </div>
          </div>

          <div className="glass-panel grid gap-3 rounded-[28px] p-4 md:min-w-[420px] md:grid-cols-[1fr_auto] md:items-end">
            <SessionSwitcher currentProfileId={viewer.profileId} profiles={profiles} />
            <div className="rounded-2xl bg-white/70 px-4 py-3">
              <p className="text-sm font-medium text-[var(--foreground)]">{viewer.fullName}</p>
              <p className="text-xs text-[var(--muted)]">
                {viewer.platformRole === "PLATFORM_ADMIN"
                  ? "Platform Admin"
                  : viewer.orgRole?.replaceAll("_", " ") ?? "No org role"}
                {" · "}
                {viewer.tenantName}
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-8 lg:flex-row">
        <aside className="glass-panel h-fit rounded-[28px] p-4 lg:w-64">
          <nav className="space-y-2">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="block rounded-2xl px-4 py-3 text-sm font-medium text-[var(--foreground)] transition hover:bg-white/70"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>

        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
