'use server';

import { revalidatePath } from 'next/cache';

import { z } from 'zod';

import { userHasPermission } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

type Result = { ok: true } | { ok: false; error: 'unauthorized' | 'unknown' };

const Input = z.object({ keepId: z.uuid(), removeId: z.uuid() }).refine((v) => v.keepId !== v.removeId);

/** Fold a duplicate contact into the one that stays (its cases move over). */
export async function mergeContactsAction(keepId: string, removeId: string): Promise<Result> {
  const parsed = Input.safeParse({ keepId, removeId });
  if (!parsed.success) return { ok: false, error: 'unknown' };
  if (!(await userHasPermission('manage_lookups'))) return { ok: false, error: 'unauthorized' };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('merge_professional_contacts', {
    p_keep: parsed.data.keepId,
    p_remove: parsed.data.removeId,
  });
  if (error || data !== true) {
    console.error('[mergeContacts] failed', error?.code);
    return { ok: false, error: 'unknown' };
  }
  revalidatePath('/contacts');
  return { ok: true };
}
