import type { ClientCaseRow, ClientListItem } from '../types';

import { sortContactCases } from './contact-cases';

/**
 * Borrowers are copied per case, so one person can appear on several cases.
 * Rows sharing a group key (national id, else borrower id) become one client;
 * contact details come from the most recently updated case that has them.
 * Nameless clients (shown as `noName`) sort last.
 */
export function groupClients(rows: ReadonlyArray<ClientCaseRow>, noName = ''): ClientListItem[] {
  const byKey = new Map<string, ClientCaseRow[]>();
  for (const r of rows) byKey.set(r.groupKey, [...(byKey.get(r.groupKey) ?? []), r]);
  return [...byKey.values()]
    .map((group) => {
      const recent = [...group].sort((a, b) => b.case.updatedAt.localeCompare(a.case.updatedAt));
      const pick = (f: (r: ClientCaseRow) => string | null): string | null =>
        recent.map(f).find((v) => !!v?.trim()) ?? null;
      const cases = sortContactCases([...new Map(group.map((r) => [r.case.caseId, r.case])).values()]);
      return {
        id: recent[0]!.borrowerId,
        borrowerIds: group.map((r) => r.borrowerId),
        name: recent[0]!.name,
        phone: pick((r) => r.phone),
        landline: pick((r) => r.landline),
        email: pick((r) => r.email),
        cases,
        activeCases: cases.filter((c) => !c.isArchived).length,
      };
    })
    .sort((a, b) => Number(a.name === noName) - Number(b.name === noName) || a.name.localeCompare(b.name, 'he'));
}

/** Clients whose name, email, case number or phone holds the query. */
export function filterClients(clients: ReadonlyArray<ClientListItem>, query: string): ClientListItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...clients];
  const digits = q.replace(/\D/g, '');
  return clients.filter((c) => {
    const text = [c.name, c.email, ...c.cases.map((k) => k.caseNumber)].join(' ').toLowerCase();
    if (text.includes(q)) return true;
    return digits.length >= 3 && [c.phone, c.landline].some((p) => (p ?? '').replace(/\D/g, '').includes(digits));
  });
}
