"use client";

/**
 * What this file does: Lets the user switch demo personas so the same code paths can be explored under different permissions.
 * What calls it: `src/components/layout/app-shell.tsx`.
 * What it calls: The session REST endpoint and Next.js router refresh.
 * Junior pitfall: Updating the cookie without invalidating client-side caches, which leaves the UI showing the previous user's data.
 */

import { startTransition, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import type { SessionProfile } from "@/types/domain";

export function SessionSwitcher({
  currentProfileId,
  profiles,
}: {
  currentProfileId: string;
  profiles: SessionProfile[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [value, setValue] = useState(currentProfileId);
  const [isSaving, setIsSaving] = useState(false);

  async function switchProfile(nextProfileId: string) {
    setIsSaving(true);

    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileId: nextProfileId }),
      });

      if (!response.ok) {
        throw new Error("Failed to switch session profile.");
      }

      queryClient.clear();

      startTransition(() => {
        router.refresh();
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
      <span className="eyebrow text-[11px]">Demo Persona</span>
      <select
        value={value}
        disabled={isSaving}
        onChange={(event) => {
          const nextValue = event.target.value;
          setValue(nextValue);
          void switchProfile(nextValue);
        }}
        className="rounded-2xl border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-3 text-sm text-[var(--foreground)] outline-none"
      >
        {profiles.map((profile) => (
          <option key={profile.id} value={profile.id}>
            {profile.label}
          </option>
        ))}
      </select>
    </label>
  );
}
