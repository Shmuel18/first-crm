'use server';

import { revalidatePath } from 'next/cache';

import { z } from 'zod';

import { createClient } from '@/lib/supabase/server';

type Result = { ok: true } | { ok: false; error: 'unauthorized' | 'unknown' };

const Input = z.object({ contactId: z.uuid(), caseId: z.uuid() });

/** Remove a hand-made contact ↔ case link. RLS checks case edit rights. */
export async function unlinkContactFromCaseAction(contactId: string, caseId: string): Promise<Result> {
  const parsed = Input.safeParse({ contactId, caseId });
  if (!parsed.success) return { ok: false, error: 'unknown' };

  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) return { ok: false, error: 'unauthorized' };

  const { data, error } = await supabase
    .from('case_contacts')
    .delete()
    .eq('contact_id', parsed.data.contactId)
    .eq('case_id', parsed.data.caseId)
    .select('id');
  if (error || (data ?? []).length === 0) {
    console.error('[unlinkContactFromCase] failed', error?.code);
    return { ok: false, error: 'unknown' };
  }
  revalidatePath('/contacts');
  revalidatePath(`/cases/${parsed.data.caseId}`);
  return { ok: true };
}
