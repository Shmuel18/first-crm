import type { ContactCaseSummary } from '../types';

/**
 * A contact's cases in the order the card lists them: open cases first, the
 * one untouched longest at the top (what to ask the banker about), then the
 * closed ones, newest first.
 */
export function sortContactCases(cases: ReadonlyArray<ContactCaseSummary>): ContactCaseSummary[] {
  return [...cases].sort((a, b) => {
    if (a.isArchived !== b.isArchived) return a.isArchived ? 1 : -1;
    return a.isArchived
      ? b.updatedAt.localeCompare(a.updatedAt)
      : a.updatedAt.localeCompare(b.updatedAt);
  });
}

/** Whole days between an ISO timestamp and now (never negative). */
export function daysSince(iso: string, now: Date): number {
  const ms = now.getTime() - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}
