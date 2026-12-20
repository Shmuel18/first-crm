import { describe, expect, it } from 'vitest';

import { attentionReasonsFor, type AttentionSignals } from './case-attention';

const NOW = new Date('2026-12-20T10:00:00Z');
const RECENT = '2026-12-18T10:00:00Z';
const OLD = '2026-11-20T10:00:00Z';
const PAST_TARGET = '2026-12-01';
const FAR_TARGET = '2027-03-01';

const none: AttentionSignals = { openTaskCaseIds: new Set(), touchedCaseIds: new Set() };

function kase(target_date: string | null, updated_at: string, targetDateExempt = false) {
  return { id: 'a', target_date, updated_at, targetDateExempt };
}

describe('attentionReasonsFor', () => {
  it('lists nothing for a quiet case with a far target date and no task', () => {
    expect(attentionReasonsFor(kase(FAR_TARGET, OLD), none, NOW)).toEqual([]);
  });

  it('lists a case with an open task', () => {
    const s = { ...none, openTaskCaseIds: new Set(['a']) };
    expect(attentionReasonsFor(kase(FAR_TARGET, RECENT), s, NOW)).toEqual(['open_task']);
  });

  it('lists a past-target case nobody touched for two weeks', () => {
    expect(attentionReasonsFor(kase(PAST_TARGET, OLD), none, NOW)).toEqual(['overdue_untouched']);
  });

  it('skips a past-target case that was edited recently', () => {
    expect(attentionReasonsFor(kase(PAST_TARGET, RECENT), none, NOW)).toEqual([]);
  });

  it('skips a past-target case whose task or comment moved in the last two weeks', () => {
    const s = { ...none, touchedCaseIds: new Set(['a']) };
    expect(attentionReasonsFor(kase(PAST_TARGET, OLD), s, NOW)).toEqual([]);
  });

  it('always lists a case whose target date falls within the coming week', () => {
    expect(attentionReasonsFor(kase('2026-12-24', RECENT), none, NOW)).toEqual(['target_this_week']);
  });

  it('lists an active case with no target date, so it can never hide', () => {
    expect(attentionReasonsFor(kase(null, RECENT), none, NOW)).toEqual(['no_target_date']);
  });

  it('does not ask for a target date in a stage that needs none', () => {
    expect(attentionReasonsFor(kase(null, RECENT, true), none, NOW)).toEqual([]);
  });
});
