import type { ContactKind, ContactListItem } from '../types';

/** Contacts of a group (or all) whose name, phone, email, bank or company holds the query. */
export function filterContacts(
  contacts: ReadonlyArray<ContactListItem>,
  kind: ContactKind | 'all',
  query: string,
): ContactListItem[] {
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  return contacts.filter((c) => {
    if (kind !== 'all' && c.kind !== kind) return false;
    if (!q) return true;
    const text = [c.name, c.email, c.bankName, c.company, c.branch, c.role_title].join(' ').toLowerCase();
    if (text.includes(q)) return true;
    return digits.length >= 3 && [c.phone, c.whatsapp].some((p) => (p ?? '').replace(/\D/g, '').includes(digits));
  });
}
