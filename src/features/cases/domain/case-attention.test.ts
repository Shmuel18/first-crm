import { describe, expect, it } from 'vitest';

import { attentionReasonsFor, type AttentionSignals } from './case-attention';

const NOW = new Date('2026-12-20T10:00:00Z');
const RECENT = '2026-12-18T10:00:00Z';
const OLD = '2026-11-20T10:00:00Z';
const PAST_TARGET = '2026-12-01';

const none: AttentionSignals = { openTaskCaseIds: new Set(), touchedCaseIds: new Set() };

describe('attentionReasonsFor', () => {
  it('lists nothing for a quiet case with no task and no passed target', () => {
    expect(attentionReasonsFor({ id: 'a', target_date: null, updated_at: OLD }, none, NOW)).toEqual([]);
  });

  it('lists a case with an open task', () => {
    const s = { ...none, openTaskCaseIds: new Set(['a']) };
    expect(attentionReasonsFor({ id: 'a', target_date: null, updated_at: RECENT }, s, NOW)).toEqual([
      'open_task',
    ]);
  });

  it('lists a past-target case nobody touched for two weeks', () => {
    expect(
      attentionReasonsFor({ id: 'a', target_date: PAST_TARGET, updated_at: OLD }, none, NOW),
    ).toEqual(['overdue_untouched']);
  });

  it('skips a past-target case that was edited recently', () => {
    expect(
      attentionReasonsFor({ id: 'a', target_date: PAST_TARGET, updated_at: RECENT }, none, NOW),
    ).toEqual([]);
  });

  it('skips a past-target case whose task or comment moved in the last two weeks', () => {
    const s = { ...none, touchedCaseIds: new Set(['a']) };
    expect(
      attentionReasonsFor({ id: 'a', target_date: PAST_TARGET, updated_at: OLD }, s, NOW),
    ).toEqual([]);
  });
});
