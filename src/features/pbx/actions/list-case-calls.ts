'use server';

import { getLocale } from 'next-intl/server';
import { z } from 'zod';

import { getCurrentUser, isCurrentUserOwner } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

import { toCallRowView, type CallRowView } from '../domain/format-call';
import { phoneMatchKey } from '../domain/pbx-call-event';
import { listCallsForPhones, listStaffNamesByPhone } from '../services/pbx-calls.service';

const Schema = z.object({ caseId: z.uuid() });

export type ListCaseCallsResult =
  | { ok: true; rows: CallRowView[] }
  | { ok: false; error: 'validation' | 'unauthorized' };

/**
 * Calls with the case's borrower numbers, for the action-bar "calls" dialog.
 * The borrower read uses the user's session, so a case they can't open
 * yields nothing; recordings go to the owner only (Kaufman, 2026-12-21).
 */
export async function listCaseCallsAction(caseId: string): Promise<ListCaseCallsResult> {
  const parsed = Schema.safeParse({ caseId });
  if (!parsed.success) return { ok: false, error: 'validation' };
  if (!(await getCurrentUser())) return { ok: false, error: 'unauthorized' };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('case_borrowers')
    .select('borrowers(phone, landline_phone)')
    .eq('case_id', parsed.data.caseId);
  if (error) {
    console.error('[listCaseCalls] borrowers read failed', { code: error.code });
    return { ok: false, error: 'unauthorized' };
  }
  const phones = new Set<string>();
  for (const row of data ?? []) {
    for (const p of [row.borrowers?.phone, row.borrowers?.landline_phone]) {
      const key = p ? phoneMatchKey(p) : null;
      if (key) phones.add(key);
    }
  }

  const [calls, isOwner, locale, staffByPhone] = await Promise.all([
    listCallsForPhones([...phones]),
    isCurrentUserOwner(),
    getLocale(),
    listStaffNamesByPhone(),
  ]);
  return {
    ok: true,
    rows: calls.map((c) => toCallRowView(c, { locale, canHearRecordings: isOwner, staffByPhone, showForwardedNumber: isOwner })),
  };
}
