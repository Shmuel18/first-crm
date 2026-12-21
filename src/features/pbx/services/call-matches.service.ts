import { createClient } from '@/lib/supabase/server';
import { formatPersonName } from '@/lib/utils/person-name';

import type { CallMatch } from '../domain/missed-calls';
import { phoneMatchKey } from '../domain/pbx-call-event';

/**
 * Resolve numbers to existing clients (borrowers on a case) or open leads.
 * Uses the user's own session, so RLS keeps it to people they can already
 * see. Stored Israeli phones are canonical 0XXXXXXXXX, which the PBX numbers
 * are folded to, so a plain IN matches. A client wins over a lead.
 */
export async function matchPhones(
  phones: ReadonlyArray<string>,
): Promise<Map<string, CallMatch>> {
  const out = new Map<string, CallMatch>();
  if (phones.length === 0) return out;
  const list = phones.join(',');
  const supabase = await createClient();
  const [borrowers, leads] = await Promise.all([
    supabase
      .from('borrowers')
      .select('first_name, last_name, phone, landline_phone, case_borrowers(case_id)')
      .is('deleted_at', null)
      .or(`phone.in.(${list}),landline_phone.in.(${list})`),
    supabase
      .from('leads')
      .select('first_name, last_name, phone')
      .is('deleted_at', null)
      .neq('status', 'converted')
      .in('phone', [...phones]),
  ]);
  if (borrowers.error || leads.error) {
    console.error('[matchPhones] query failed', {
      code: borrowers.error?.code ?? leads.error?.code,
    });
  }
  for (const l of leads.data ?? []) {
    const key = l.phone ? phoneMatchKey(l.phone) : null;
    if (key) out.set(key, { kind: 'lead', name: formatPersonName(l.first_name, l.last_name) });
  }
  for (const b of borrowers.data ?? []) {
    const caseId = b.case_borrowers[0]?.case_id;
    if (!caseId) continue;
    const name = formatPersonName(b.first_name, b.last_name);
    for (const p of [b.phone, b.landline_phone]) {
      const key = p ? phoneMatchKey(p) : null;
      if (key) out.set(key, { kind: 'client', name, caseId });
    }
  }
  return out;
}
