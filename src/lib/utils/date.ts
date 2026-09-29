/**
 * What this file does: Provides small date utilities shared by deadline calculations and status normalization.
 * What calls it: Services that create acknowledgment deadlines and report overdue work.
 * What it calls: JavaScript `Date`.
 * Junior pitfall: Comparing date strings lexicographically in business logic instead of normalizing them into timestamps first.
 */

export function addDays(isoString: string, days: number): string {
  const next = new Date(isoString);
  if (!Number.isFinite(next.getTime()) || !Number.isSafeInteger(days) || days < 0 || days > 366)
    throw new RangeError("A valid date and bounded whole-day offset are required.");
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString();
}

export function isPast(isoString: string, reference = new Date()): boolean {
  return new Date(isoString).getTime() < reference.getTime();
}

export function formatShortDate(isoString: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(isoString));
}
