import { describe, expect, it } from 'vitest';

import type { ContactCaseSummary } from '../types';

import { daysSince, sortContactCases } from './contact-cases';

const row = (id: string, isArchived: boolean, updatedAt: string): ContactCaseSummary => ({
  caseId: id,
  caseNumber: id,
  clientLabel: id,
  statusName: null,
  statusColor: null,
  isArchived,
  updatedAt,
  explicit: false,
});

describe('sortContactCases', () => {
  it('lists open cases first, stalest on top, then closed ones newest first', () => {
    const sorted = sortContactCases([
      row('closed-old', true, '2026-01-01T00:00:00Z'),
      row('open-fresh', false, '2026-12-20T00:00:00Z'),
      row('closed-new', true, '2026-06-01T00:00:00Z'),
      row('open-stale', false, '2026-11-01T00:00:00Z'),
    ]);
    expect(sorted.map((c) => c.caseId)).toEqual(['open-stale', 'open-fresh', 'closed-new', 'closed-old']);
  });
});

describe('daysSince', () => {
  it('counts whole days and never goes negative', () => {
    const now = new Date('2026-12-22T12:00:00Z');
    expect(daysSince('2026-12-20T13:00:00Z', now)).toBe(1);
    expect(daysSince('2026-12-23T00:00:00Z', now)).toBe(0);
  });
});
