import type { Database } from '@/types/database';

export const CONTACT_KINDS = [
  'banker',
  'appraiser',
  'lawyer',
  'insurance_agent',
  'past_client',
  'referrer',
  'other',
] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

/** The kinds a case names in its own free-text columns (and can be "sent to"). */
export type CaseFieldKind = 'appraiser' | 'lawyer' | 'insurance_agent';

type ContactRow = Database['public']['Tables']['professional_contacts']['Row'];

export type ProfessionalContact = Pick<
  ContactRow,
  'id' | 'name' | 'phone' | 'whatsapp' | 'email' | 'company' | 'notes' | 'bank_id' | 'branch' | 'role_title'
> & { kind: ContactKind };

/** A directory row: the contact plus its bank's name and how many open cases it is on. */
export type ContactListItem = ProfessionalContact & { bankName: string | null; activeCases: number };

/** One case on a contact's card. `explicit` = linked by hand (can be unlinked). */
export type ContactCaseSummary = {
  caseId: string;
  caseNumber: string;
  clientLabel: string;
  statusName: string | null;
  statusColor: string | null;
  isArchived: boolean;
  updatedAt: string;
  explicit: boolean;
};

/** A contact shown on a case, and whether it was linked by hand. */
export type CaseContactLink = { contactId: string; explicit: boolean };

export type BankOption = { id: string; name: string };

export function isContactKind(value: string): value is ContactKind {
  return (CONTACT_KINDS as readonly string[]).includes(value);
}
