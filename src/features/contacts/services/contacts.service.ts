import { createClient } from '@/lib/supabase/server';
import { formatPersonName } from '@/lib/utils/person-name';

import { sortContactCases } from '../domain/contact-cases';
import {
  isContactKind,
  type BankOption,
  type CaseContactLink,
  type ContactCaseSummary,
  type ContactListItem,
  type ProfessionalContact,
} from '../types';

const CONTACT_FULL_COLUMNS =
  'id, kind, name, phone, whatsapp, email, company, notes, bank_id, branch, role_title' as const;

const CASE_SUMMARY_COLUMNS = `
  id, case_number, is_archived, updated_at,
  status:case_statuses(name_he, color),
  case_borrowers(is_primary, borrower:borrowers(first_name, last_name))
` as const;

type Link = { contact_id: string; case_id: string; via: string };

/** Every live contact (RLS hides soft-deleted rows), ordered for display. */
export async function listProfessionalContacts(): Promise<ProfessionalContact[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('professional_contacts')
    .select(CONTACT_FULL_COLUMNS)
    .order('name', { ascending: true });
  if (error) {
    console.error('[contacts] list failed', error.code);
    return [];
  }
  return (data ?? []).flatMap((row) => (isContactKind(row.kind) ? [{ ...row, kind: row.kind }] : []));
}

/** Active lenders for the contact form's bank picker. */
export async function listBankOptions(): Promise<BankOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('banks')
    .select('id, name_he')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  if (error) {
    console.error('[contacts] banks failed', error.code);
    return [];
  }
  return (data ?? []).map((b) => ({ id: b.id, name: b.name_he }));
}

async function listLinks(filter: { contactId?: string; caseId?: string }): Promise<Link[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('contact_case_links', {
    ...(filter.contactId ? { p_contact_id: filter.contactId } : {}),
    ...(filter.caseId ? { p_case_id: filter.caseId } : {}),
  });
  if (error) {
    console.error('[contacts] links failed', error.code);
    return [];
  }
  return data ?? [];
}

/** The directory: each contact with its bank's name and its open-case count. */
export async function listContactDirectory(): Promise<ContactListItem[]> {
  const supabase = await createClient();
  const [contacts, banks, links] = await Promise.all([
    listProfessionalContacts(),
    listBankOptions(),
    listLinks({}),
  ]);
  const caseIds = [...new Set(links.map((l) => l.case_id))];
  const { data: cases } = caseIds.length
    ? await supabase.from('cases').select('id').in('id', caseIds).eq('is_archived', false)
    : { data: [] };
  const open = new Set((cases ?? []).map((c) => c.id));
  const bankName = new Map(banks.map((b) => [b.id, b.name]));
  const counts = new Map<string, Set<string>>();
  for (const l of links) {
    if (!open.has(l.case_id)) continue;
    const set = counts.get(l.contact_id) ?? new Set<string>();
    set.add(l.case_id);
    counts.set(l.contact_id, set);
  }
  return contacts.map((c) => ({
    ...c,
    bankName: c.bank_id ? (bankName.get(c.bank_id) ?? null) : null,
    activeCases: counts.get(c.id)?.size ?? 0,
  }));
}

/** Every case a contact is on, sorted for the card. */
export async function listContactCases(contactId: string, noName: string): Promise<ContactCaseSummary[]> {
  const links = await listLinks({ contactId });
  if (links.length === 0) return [];
  const explicit = new Set(links.filter((l) => l.via === 'link').map((l) => l.case_id));
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('cases')
    .select(CASE_SUMMARY_COLUMNS)
    .in('id', [...new Set(links.map((l) => l.case_id))])
    .is('deleted_at', null);
  if (error) {
    console.error('[contacts] cases failed', error.code);
    return [];
  }
  return sortContactCases(
    (data ?? []).map((c) => {
      const withBorrower = (c.case_borrowers ?? []).filter((cb) => cb.borrower !== null);
      const b = (withBorrower.find((cb) => cb.is_primary) ?? withBorrower[0])?.borrower ?? null;
      return {
        caseId: c.id,
        caseNumber: c.case_number,
        clientLabel: formatPersonName(b?.first_name, b?.last_name) || noName,
        statusName: c.status?.name_he ?? null,
        statusColor: c.status?.color ?? null,
        isArchived: c.is_archived,
        updatedAt: c.updated_at,
        explicit: explicit.has(c.id),
      };
    }),
  );
}

/** The contacts on one case (explicit links, its bankers, its named professionals). */
export async function listCaseContactLinks(caseId: string): Promise<CaseContactLink[]> {
  const links = await listLinks({ caseId });
  const byContact = new Map<string, boolean>();
  for (const l of links) byContact.set(l.contact_id, (byContact.get(l.contact_id) ?? false) || l.via === 'link');
  return [...byContact].map(([contactId, explicit]) => ({ contactId, explicit }));
}
