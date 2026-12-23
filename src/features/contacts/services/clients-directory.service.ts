import { createClient } from '@/lib/supabase/server';
import { formatPersonName } from '@/lib/utils/person-name';

import { groupClients } from '../domain/client-directory';
import type { ClientCaseRow, ClientListItem } from '../types';

const CLIENT_CASE_COLUMNS = `
  id, case_number, is_archived, updated_at,
  status:case_statuses(name_he, color),
  case_borrowers(borrower:borrowers(id, first_name, last_name, phone, landline_phone, email, national_id, deleted_at))
` as const;

/**
 * Every client (borrower) on a case the user may see — RLS scopes the cases —
 * grouped into one entry per person. The national id only groups rows here;
 * it never leaves the server.
 */
export async function listClientDirectory(noName: string): Promise<ClientListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('cases').select(CLIENT_CASE_COLUMNS).is('deleted_at', null);
  if (error) {
    console.error('[contacts] clients failed', error.code);
    return [];
  }
  const rows: ClientCaseRow[] = (data ?? []).flatMap((c) =>
    (c.case_borrowers ?? []).flatMap(({ borrower: b }) => {
      if (!b || b.deleted_at) return [];
      const nid = (b.national_id ?? '').replace(/\D/g, '');
      const name = formatPersonName(b.first_name, b.last_name) || noName;
      return [
        {
          borrowerId: b.id,
          groupKey: nid.length >= 5 ? `nid:${nid}` : `b:${b.id}`,
          name,
          phone: b.phone,
          landline: b.landline_phone,
          email: b.email,
          case: {
            caseId: c.id,
            caseNumber: c.case_number,
            clientLabel: name,
            statusName: c.status?.name_he ?? null,
            statusColor: c.status?.color ?? null,
            isArchived: c.is_archived,
            updatedAt: c.updated_at,
            explicit: false,
          },
        },
      ];
    }),
  );
  return groupClients(rows, noName);
}
