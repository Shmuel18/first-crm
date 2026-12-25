import { describe, expect, it } from 'vitest';

import { callKind, formatCallDuration } from './format-call';
import { groupMissedCalls, isMissedIncoming, type PbxCall } from './missed-calls';

function call(over: Partial<PbxCall>): PbxCall {
  return {
    call_id: 'x', direction: 'incoming', status: 'no_answer', ended: true,
    external_phone: '0501111111', agent: null, duration_sec: null, recording_url: null,
    started_at: '2026-12-21T10:00:00Z', internal_from: null, internal_from_id: null, internal_to: null, forwarded_to: null, ...over,
  };
}

describe('isMissedIncoming', () => {
  it('only finished, unanswered, incoming calls with a number', () => {
    expect(isMissedIncoming(call({}))).toBe(true);
    expect(isMissedIncoming(call({ status: 'answered' }))).toBe(false);
    expect(isMissedIncoming(call({ ended: false, status: 'ringing' }))).toBe(false);
    expect(isMissedIncoming(call({ direction: 'outgoing' }))).toBe(false);
    expect(isMissedIncoming(call({ external_phone: null }))).toBe(false);
  });
});

describe('groupMissedCalls', () => {
  it('one row per number with count + latest time, newest first', () => {
    const rows = groupMissedCalls(
      [
        call({ started_at: '2026-12-21T09:00:00Z' }),
        call({ started_at: '2026-12-21T11:00:00Z' }),
        call({ external_phone: '0502222222', started_at: '2026-12-21T10:00:00Z' }),
      ],
      [],
    );
    expect(rows).toEqual([
      { phone: '0501111111', count: 2, lastAt: '2026-12-21T11:00:00Z' },
      { phone: '0502222222', count: 1, lastAt: '2026-12-21T10:00:00Z' },
    ]);
  });

  it('a later answered call with the number clears it; an earlier one does not', () => {
    const missed = [call({ started_at: '2026-12-21T10:00:00Z' })];
    const later = call({ status: 'answered', direction: 'outgoing', started_at: '2026-12-21T12:00:00Z' });
    const earlier = call({ status: 'answered', started_at: '2026-12-21T08:00:00Z' });
    expect(groupMissedCalls(missed, [later])).toEqual([]);
    expect(groupMissedCalls(missed, [earlier])).toHaveLength(1);
  });
});

describe('call display helpers', () => {
  it('formats durations', () => {
    expect(formatCallDuration(27)).toBe('0:27');
    expect(formatCallDuration(125)).toBe('2:05');
  });
  it('classifies calls', () => {
    expect(callKind({ ended: true, status: 'answered', direction: 'incoming' })).toBe('incoming');
    expect(callKind({ ended: true, status: 'answered', direction: 'outgoing' })).toBe('outgoing');
    expect(callKind({ ended: true, status: 'no_answer', direction: 'incoming' })).toBe('missed');
    expect(callKind({ ended: true, status: 'busy', direction: 'outgoing' })).toBe('unanswered_out');
    expect(callKind({ ended: false, status: 'ringing', direction: null })).toBe('ongoing');
  });
});

describe('internal calls', () => {
  it('get their own kind and stay out of the missed tab', () => {
    const c = call({ direction: 'outgoing', external_phone: null, internal_to: 'מזכירות', internal_from_id: '1674745827' });
    expect(callKind(c)).toBe('internal_missed');
    expect(callKind({ ...c, status: 'answered' })).toBe('internal');
  });
});
