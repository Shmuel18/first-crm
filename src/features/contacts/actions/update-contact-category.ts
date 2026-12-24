'use server';

import { isBuiltInKind } from '../domain/contact-categories';
import { UpdateContactCategorySchema, type ContactCategoryActionState } from '../schemas/contact-category.schema';

import { editStoredCategories } from './contact-category-shared';

/** Settings → Contact categories: rename a category (built-ins included — only their names change). */
export async function updateContactCategoryAction(input: unknown): Promise<ContactCategoryActionState> {
  const parsed = UpdateContactCategorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'validation' };
  const entry = parsed.data;
  return editStoredCategories('updateContactCategory', (entries) => {
    const known = isBuiltInKind(entry.key) || entries.some((e) => e.key === entry.key);
    if (!known) return 'missing';
    const rest = entries.filter((e) => e.key !== entry.key);
    const at = entries.findIndex((e) => e.key === entry.key);
    return at < 0 ? [...rest, entry] : [...rest.slice(0, at), entry, ...rest.slice(at)];
  });
}
