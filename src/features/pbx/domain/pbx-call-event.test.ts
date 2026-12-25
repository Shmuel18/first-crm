import { describe, expect, it } from 'vitest';

import { isExternalPhone, parsePbxCallEvent, phoneMatchKey } from './pbx-call-event';

// Shapes as ClickCall sent them on prod (numbers replaced).
const BLANK = {
  line: '25681681', agent: '', queue: 'Office', callee: '', caller: '', status: '',
  call_id: 'c1', duration: '', end_time: '', direction: '', extension: '',
  raw_status: '', start_time: '', recording_url: '',
};

describe('parsePbxCallEvent', () => {
  it('ringing: open call, no phone yet', () => {
    const e = parsePbxCallEvent({ ...BLANK, event: 'ringing', status: 'ringing' });
    expect(e).toMatchObject({ callId: 'c1', status: 'ringing', ended: false, externalPhone: null });
  });

  it('noanswer: terminal, incoming caller is the client', () => {
    const e = parsePbxCallEvent({
      ...BLANK, event: 'noanswer', status: 'no_answer', direction: 'incoming',
      caller: '0501234567', callee: '025681681', duration: '5', agent: 'Moshe',
    });
    expect(e).toMatchObject({
      status: 'no_answer', ended: true, direction: 'incoming',
      externalPhone: '0501234567', durationSec: 5, agent: 'Moshe',
    });
  });

  it('end of answered outgoing call: callee is the client, recording kept', () => {
    const e = parsePbxCallEvent({
      ...BLANK, event: 'end', status: 'answered', direction: 'outgoing',
      caller: '025681681', callee: '+972-50-123-4567', duration: '27',
      recording_url: 'https://pbx.example/rec/play',
    });
    expect(e).toMatchObject({
      ended: true, externalPhone: '0501234567', durationSec: 27,
      recordingUrl: 'https://pbx.example/rec/play',
    });
  });

  it('answer is not terminal', () => {
    expect(parsePbxCallEvent({ ...BLANK, event: 'answer', status: 'answered' })?.ended).toBe(false);
  });

  it('ignores bodies without a call id', () => {
    expect(parsePbxCallEvent({})).toBeNull();
    expect(parsePbxCallEvent(null)).toBeNull();
    expect(parsePbxCallEvent('x')).toBeNull();
    expect(parsePbxCallEvent({ ...BLANK, call_id: '' })).toBeNull();
  });
});

describe('phoneMatchKey', () => {
  it('folds formats to one key', () => {
    expect(phoneMatchKey('050-123-4567')).toBe('0501234567');
    expect(phoneMatchKey('+972 50 1234567')).toBe('0501234567');
    expect(phoneMatchKey('+1 (212) 555-0100')).toBe('12125550100');
  });
  it('rejects too-short input', () => {
    expect(phoneMatchKey('123')).toBeNull();
    expect(phoneMatchKey('')).toBeNull();
  });
});

describe('isExternalPhone', () => {
  it('keeps real Israeli and 1-800 numbers, drops extension ids', () => {
    expect(isExternalPhone('0527147927')).toBe(true);
    expect(isExternalPhone('025681681')).toBe(true);
    expect(isExternalPhone('1800123456')).toBe(true);
    // Kaufman ↔ secretary internal calls (prod 2026-12-21)
    expect(isExternalPhone('1674745827')).toBe(false);
    expect(isExternalPhone('6561699300')).toBe(false);
    expect(isExternalPhone(null)).toBe(false);
  });
});

describe('internal (extension-to-extension) legs', () => {
  const leg = { event: 'noanswer', status: 'no_answer', caller: '', direction: 'outgoing', call_id: 'i1' };
  it('dialled extension leg names who was called + the caller id', () => {
    const e = parsePbxCallEvent({ ...leg, callee: '200', agent: 'מזכירות', extension: '1674745827' });
    expect(e?.internal).toEqual({ from: null, fromId: '1674745827', to: 'מזכירות' });
    expect(e?.externalPhone).toBeNull();
  });
  it('internal-id leg names who called', () => {
    const e = parsePbxCallEvent({ ...leg, callee: '1674745827', agent: 'משה', extension: '1674745827' });
    expect(e?.internal).toEqual({ from: 'משה', fromId: '1674745827', to: null });
    expect(e?.externalPhone).toBeNull();
  });
  it('a real outgoing number is not internal', () => {
    expect(parsePbxCallEvent({ ...leg, callee: '0527147927', agent: 'משה' })?.internal).toBeNull();
  });
});

describe('forwarded to a mobile (after hours)', () => {
  it('no queue + callee = extension = a mobile → forwardedTo', () => {
    const e = parsePbxCallEvent({
      ...BLANK, line: '', queue: '', event: 'noanswer', status: 'no_answer', direction: 'incoming',
      caller: '+972501234567', callee: '0539999999', extension: '0539999999',
    });
    expect(e).toMatchObject({ externalPhone: '0501234567', forwardedTo: '0539999999' });
  });

  it('a queued incoming call is not forwarded', () => {
    const e = parsePbxCallEvent({
      ...BLANK, event: 'end', status: 'answered', direction: 'incoming',
      caller: '0501234567', callee: '97225681681', extension: '200',
    });
    expect(e?.forwardedTo).toBeNull();
  });
});
