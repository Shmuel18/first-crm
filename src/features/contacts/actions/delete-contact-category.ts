'use server';

import { createClient } from '@/lib/supabase/server';

import { isBuiltInKind } from '../domain/contact-categories';
import { DeleteContactCategorySchema, type ContactCategoryActionState } from '../schemas/contact-category.schema';

import { editStoredCategories } from './contact-category-shared';

/**
 * Settings → Contact categories: remove one of the office's own categories.
 * Built-ins can't go (code depends on them); a category still holding live
 * contacts can't either — move them first.
 */
export async function deleteContactCategoryAction(input: unknown): Promise<ContactCategoryActionState> {
  const parsed = DeleteContactCategorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'validation' };
  const { key } = parsed.data;
  if (isBuiltInKind(key)) return { ok: false, error: 'builtin' };

  const supabase = await createClient();
  const { count, error } = await supabase
    .from('professional_contacts')
    .select('id', { count: 'exact', head: true })
    .eq('kind', key);
  if (error) {
    console.error('[deleteContactCategory] count failed', error.code);
    return { ok: false, error: 'unknown' };
  }
  if ((count ?? 0) > 0) return { ok: false, error: 'in_use' };

  return editStoredCategories('deleteContactCategory', (entries) =>
    entries.some((e) => e.key === key) ? entries.filter((e) => e.key !== key) : 'missing',
  );
}
