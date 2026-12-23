import { describe, expect, it } from 'vitest';

import type { ClientCaseRow } from '../types';

import { filterClients, groupClients } from './client-directory';

const row = (over: Partial<ClientCaseRow> & { caseId: string; updatedAt: string; archived?: boolean }): ClientCaseRow => ({
  borrowerId: `b-${over.caseId}`,
  groupKey: over.groupKey ?? `b-${over.caseId}`,
  name: over.name ?? 'דנה כהן',
  phone: over.phone ?? null,
  landline: null,
  email: over.email ?? null,
  case: {
    caseId: over.caseId,
    caseNumber: `K-${over.caseId}`,
    clientLabel: over.name ?? 'דנה כהן',
    statusName: null,
    statusColor: null,
    isArchived: over.archived ?? false,
    updatedAt: over.updatedAt,
    explicit: false,
  },
});

describe('groupClients', () => {
  it('merges one person across cases and takes the newest non-empty phone', () => {
    const out = groupClients([
      row({ caseId: '1', groupKey: 'nid-1', updatedAt: '2026-01-01', phone: '050-1111111', archived: true }),
      row({ caseId: '2', groupKey: 'nid-1', updatedAt: '2026-06-01', phone: null }),
      row({ caseId: '3', name: 'אבי לוי', updatedAt: '2026-03-01' }),
    ]);
    expect(out.map((c) => c.name)).toEqual(['אבי לוי', 'דנה כהן']);
    const dana = out[1]!;
    expect(dana.id).toBe('b-2');
    expect(dana.phone).toBe('050-1111111');
    expect(dana.cases.map((c) => c.caseId)).toEqual(['2', '1']);
    expect(dana.activeCases).toBe(1);
  });

  it('puts nameless clients last', () => {
    const out = groupClients([row({ caseId: '4', name: '?', updatedAt: '2026-01-01' }), row({ caseId: '5', name: 'תמר', updatedAt: '2026-01-01' })], '?');
    expect(out.map((c) => c.name)).toEqual(['תמר', '?']);
  });
});

describe('filterClients', () => {
  const clients = groupClients([
    row({ caseId: '7', updatedAt: '2026-01-01', phone: '052-3456789' }),
    row({ caseId: '8', name: 'אבי לוי', updatedAt: '2026-01-01' }),
  ]);
  it('matches name, case number and phone digits', () => {
    expect(filterClients(clients, 'לוי').map((c) => c.name)).toEqual(['אבי לוי']);
    expect(filterClients(clients, 'k-7').map((c) => c.name)).toEqual(['דנה כהן']);
    expect(filterClients(clients, '3456').map((c) => c.name)).toEqual(['דנה כהן']);
  });
});
