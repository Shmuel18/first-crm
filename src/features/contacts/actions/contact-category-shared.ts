import 'server-only';

import { revalidatePath } from 'next/cache';

import { isCurrentUserAdmin } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

import type { StoredContactCategory } from '../schemas/contact-category.schema';
import { readStoredCategories } from '../services/contact-categories.service';

import type { Json } from '@/types/database';

type Edit = (entries: StoredContactCategory[]) => StoredContactCategory[] | 'builtin' | 'missing';
type EditResult = { ok: true } | { ok: false; error: 'unauthorized' | 'builtin' | 'unknown' };

/** Admin-only read-modify-write of office_settings.contact_categories. */
export async function editStoredCategories(tag: string, edit: Edit): Promise<EditResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: 'unauthorized' };
  const stored = await readStoredCategories();
  if (!stored) return { ok: false, error: 'unknown' };
  const next = edit(stored.entries);
  if (next === 'builtin') return { ok: false, error: 'builtin' };
  if (next === 'missing') return { ok: false, error: 'unknown' };

  const supabase = await createClient();
  const { error } = await supabase
    .from('office_settings')
    .update({ contact_categories: next as unknown as Json }) // array of plain JSON objects
    .eq('id', stored.id);
  if (error) {
    console.error(`[${tag}] update failed`, error.code);
    return { ok: false, error: 'unknown' };
  }
  revalidatePath('/settings/contact-categories');
  revalidatePath('/contacts');
  return { ok: true };
}
