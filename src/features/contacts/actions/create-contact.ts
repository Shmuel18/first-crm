'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';

import type { ContactActionState } from '../schemas/contact.schema';

import { parseContactForm } from './save-contact-shared';

export async function createContactAction(
  _prev: ContactActionState,
  formData: FormData,
): Promise<ContactActionState> {
  const parsed = await parseContactForm(formData);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) return { ok: false, error: 'unauthorized' };

  const { error } = await supabase.from('professional_contacts').insert({
    ...parsed.data,
    created_by: userRes.user.id,
    updated_by: userRes.user.id,
  });
  if (error) {
    console.error('[createContact] insert failed', error.code);
    return { ok: false, error: 'unknown' };
  }
  revalidatePath('/contacts');
  return { ok: true };
}
