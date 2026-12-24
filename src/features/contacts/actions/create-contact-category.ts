'use server';

import { randomUUID } from 'node:crypto';

import { ContactCategoryNamesSchema, type ContactCategoryActionState } from '../schemas/contact-category.schema';

import { editStoredCategories } from './contact-category-shared';

/** Settings → Contact categories: add one of the office's own categories. */
export async function createContactCategoryAction(input: unknown): Promise<ContactCategoryActionState> {
  const parsed = ContactCategoryNamesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'validation' };
  const key = `c_${randomUUID().replace(/-/g, '').slice(0, 10)}`;
  return editStoredCategories('createContactCategory', (entries) => [...entries, { key, ...parsed.data }]);
}
