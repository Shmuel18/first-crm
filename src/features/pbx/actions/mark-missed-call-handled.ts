'use server';

import { z } from 'zod';

import { getCurrentUser, userHasPermission } from '@/lib/auth/permissions';

import { markMissedCallsHandled } from '../services/pbx-calls.service';

const Schema = z.object({ phone: z.string().regex(/^\d{7,20}$/) });

export type MarkMissedCallHandledResult =
  | { ok: true }
  | { ok: false; error: 'validation' | 'unauthorized' | 'unknown' };

/**
 * "Handled" on a missed-call row of the leads screen: closes every open
 * missed call from that number. Same audience as the panel itself
 * (view_all_leads — the office-wide lead inbox).
 */
export async function markMissedCallHandledAction(
  phone: string,
): Promise<MarkMissedCallHandledResult> {
  const parsed = Schema.safeParse({ phone });
  if (!parsed.success) return { ok: false, error: 'validation' };

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'unauthorized' };
  if (!(await userHasPermission('view_all_leads'))) return { ok: false, error: 'unauthorized' };

  const done = await markMissedCallsHandled(parsed.data.phone, user.id);
  return done ? { ok: true } : { ok: false, error: 'unknown' };
}
