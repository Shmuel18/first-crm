import { describe, expect, it } from 'vitest';

import type { ContactListItem } from '../types';

import { filterContacts } from './contact-filter';

const c = (over: Partial<ContactListItem>): ContactListItem => ({
  id: over.name ?? 'x',
  kind: 'banker',
  name: 'x',
  phone: null,
  whatsapp: null,
  email: null,
  company: null,
  notes: null,
  bank_id: null,
  branch: null,
  role_title: null,
  bankName: null,
  activeCases: 0,
  ...over,
});

const list = [
  c({ name: 'Ruti', bankName: 'Hapoalim', phone: '03-555-1234' }),
  c({ name: 'Dan', kind: 'appraiser' }),
];

describe('filterContacts', () => {
  it('filters by group', () => {
    expect(filterContacts(list, 'appraiser', '').map((x) => x.name)).toEqual(['Dan']);
  });
  it('matches name, bank and phone digits', () => {
    expect(filterContacts(list, 'all', 'hapo').map((x) => x.name)).toEqual(['Ruti']);
    expect(filterContacts(list, 'all', '5551234').map((x) => x.name)).toEqual(['Ruti']);
  });
});
