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

/** A client (borrower) as the contacts directory shows them: one entry per person across cases. */
export type ClientListItem = {
  /** One of the person's borrower ids — the card's URL key (never the national id). */
  id: string;
  borrowerIds: string[];
  name: string;
  phone: string | null;
  landline: string | null;
  email: string | null;
  cases: ContactCaseSummary[];
  activeCases: number;
};

/** One borrower-on-a-case row, before grouping by person. `groupKey` stays server-side. */
export type ClientCaseRow = {
  borrowerId: string;
  groupKey: string;
  name: string;
  phone: string | null;
  landline: string | null;
  email: string | null;
  case: ContactCaseSummary;
};
