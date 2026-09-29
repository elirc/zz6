"use client";

/**
 * What this file does: Centralizes browser-side JSON fetch behavior and error handling for API hooks.
 * What calls it: The domain-specific React Query hooks in `src/hooks`.
 * What it calls: The browser `fetch()` API.
 * Junior pitfall: Copy-pasting fetch boilerplate into each component until error handling and headers drift apart.
 */

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { error?: { message?: string } }
      | null;
    throw new Error(body?.error?.message ?? "Request failed.");
  }

  return (await response.json()) as T;
}
