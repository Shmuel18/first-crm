'use server';

import { revalidatePath } from 'next/cache';

import { z } from 'zod';

import { createClient } from '@/lib/supabase/server';

type Result = { ok: true } | { ok: false; error: 'unauthorized' | 'unknown' };

const Input = z.object({ contactId: z.uuid(), caseId: z.uuid() });

/** Put a contact on a case. Linking twice is a no-op. RLS checks case edit rights. */
export async function linkContactToCaseAction(contactId: string, caseId: string): Promise<Result> {
  const parsed = Input.safeParse({ contactId, caseId });
  if (!parsed.success) return { ok: false, error: 'unknown' };

  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) return { ok: false, error: 'unauthorized' };

  const { error } = await supabase.from('case_contacts').insert({
    contact_id: parsed.data.contactId,
    case_id: parsed.data.caseId,
    created_by: userRes.user.id,
  });
  if (error && error.code !== '23505') {
    console.error('[linkContactToCase] failed', error.code);
    return { ok: false, error: error.code === '42501' ? 'unauthorized' : 'unknown' };
  }
  revalidatePath('/contacts');
  revalidatePath(`/cases/${parsed.data.caseId}`);
  return { ok: true };
}
