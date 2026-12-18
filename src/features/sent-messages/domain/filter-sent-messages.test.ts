import { describe, expect, it } from 'vitest';

import { filterSentMessages } from './filter-sent-messages';
import type { SentMessage, SentMessagesFilter } from '../types';

const msg = (id: string, over: Partial<SentMessage>): SentMessage => ({
  id,
  caseId: 'c',
  clientLabel: 'ישראל ישראלי',
  kind: 'advisor_message',
  channel: 'email',
  recipient: 'a@b.com',
  subject: 'נושא',
  body: 'תוכן',
  senderId: 'u1',
  senderName: 'דנה',
  createdAt: '2026-12-10T10:00:00Z',
  ...over,
});
const none: SentMessagesFilter = { q: '', channel: null, sender: null, from: null, to: null };
const ids = (list: SentMessage[]): string[] => list.map((m) => m.id);

describe('filterSentMessages', () => {
  const list = [
    msg('a', {}),
    msg('b', { channel: 'whatsapp', recipient: '0501234567', senderId: 'u2' }),
    msg('c', { clientLabel: 'כהן משה', subject: 'בקשת מסמכים', createdAt: '2026-12-14T22:30:00Z' }),
  ];

  it('returns everything with no filter', () => {
    expect(ids(filterSentMessages(list, none))).toEqual(['a', 'b', 'c']);
  });

  it('filters by channel and sender', () => {
    expect(ids(filterSentMessages(list, { ...none, channel: 'whatsapp' }))).toEqual(['b']);
    expect(ids(filterSentMessages(list, { ...none, sender: 'u1' }))).toEqual(['a', 'c']);
  });

  it('searches client, subject, recipient and body', () => {
    expect(ids(filterSentMessages(list, { ...none, q: 'כהן' }))).toEqual(['c']);
    expect(ids(filterSentMessages(list, { ...none, q: 'מסמכים' }))).toEqual(['c']);
    expect(ids(filterSentMessages(list, { ...none, q: '050123' }))).toEqual(['b']);
  });

  it('date range uses the Israel calendar day, inclusive', () => {
    // 2026-12-14T22:30Z is already Dec 15 in Israel (UTC+2 in winter).
    expect(ids(filterSentMessages(list, { ...none, from: '2026-12-15' }))).toEqual(['c']);
    expect(ids(filterSentMessages(list, { ...none, to: '2026-12-14' }))).toEqual(['a', 'b']);
  });
});
