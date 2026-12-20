/**
 * "Needs attention" view (Kaufman, 2026-12): instead of the whole book, show
 * only the cases that call for action, each with the reason it is listed.
 *
 * Rule (chosen after measuring prod: broader rules listed 65 of 83 cases):
 *  - the case has an open task, OR
 *  - its target date has passed AND nobody touched it for UNTOUCHED_DAYS.
 * Pure; the signals are gathered by services/case-attention.service.ts.
 */

import { getTargetDateState } from './target-date';

/** Days without any activity before an overdue case is listed. */
export const UNTOUCHED_DAYS = 14;

export const ATTENTION_REASONS = ['overdue_untouched', 'open_task'] as const;

export type AttentionReason = (typeof ATTENTION_REASONS)[number];

export type AttentionSignals = {
  /** Cases with at least one pending / in-progress task. */
  openTaskCaseIds: ReadonlySet<string>;
  /** Cases with any activity (task, comment, document, email) since the cutoff. */
  touchedCaseIds: ReadonlySet<string>;
};

type AttentionCase = { id: string; target_date: string | null; updated_at: string };

/** The instant before which a case with no activity counts as untouched. */
export function untouchedCutoff(now: Date): Date {
  return new Date(now.getTime() - UNTOUCHED_DAYS * 24 * 60 * 60 * 1000);
}

/** Why this case needs attention, most urgent first. Empty = not listed. */
export function attentionReasonsFor(
  c: AttentionCase,
  s: AttentionSignals,
  now: Date,
): AttentionReason[] {
  const untouched =
    !s.touchedCaseIds.has(c.id) && new Date(c.updated_at).getTime() < untouchedCutoff(now).getTime();
  const flags: Record<AttentionReason, boolean> = {
    overdue_untouched: untouched && getTargetDateState(c.target_date, now) === 'overdue',
    open_task: s.openTaskCaseIds.has(c.id),
  };
  return ATTENTION_REASONS.filter((r) => flags[r]);
}
