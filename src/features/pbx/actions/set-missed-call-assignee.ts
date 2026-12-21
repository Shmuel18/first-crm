'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { isCurrentUserOwner } from '@/lib/auth/permissions';

import { setMissedCallAssignee } from '../services/pbx-calls.service';

const Schema = z.object({ userId: z.uuid().nullable() });

export type SetMissedCallAssigneeResult =
  | { ok: true }
  | { ok: false; error: 'validation' | 'unauthorized' | 'unknown' };

/** Owner picks who gets the call-back task for a missed call (mig 264). */
export async function setMissedCallAssigneeAction(
  userId: string | null,
): Promise<SetMissedCallAssigneeResult> {
  const parsed = Schema.safeParse({ userId });
  if (!parsed.success) return { ok: false, error: 'validation' };
  if (!(await isCurrentUserOwner())) return { ok: false, error: 'unauthorized' };
  const done = await setMissedCallAssignee(parsed.data.userId);
  if (!done) return { ok: false, error: 'unknown' };
  revalidatePath('/calls');
  return { ok: true };
}
