import { z } from 'zod';

import { requiredShortString } from '@/lib/validators/form-primitives';

/** A category key: what professional_contacts.kind stores (DB check mirrors it). */
export const CONTACT_CATEGORY_KEY = /^[a-z][a-z0-9_]{1,40}$/;

const optionalName = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
  z.string().trim().max(60).nullable().optional(),
);

/** The names an office gives a category (Settings → Contact categories form). */
export const ContactCategoryNamesSchema = z.object({
  label_he: requiredShortString(60),
  plural_he: requiredShortString(60),
  label_en: optionalName,
  plural_en: optionalName,
});

/** One entry of office_settings.contact_categories. */
export const StoredContactCategorySchema = ContactCategoryNamesSchema.extend({
  key: z.string().regex(CONTACT_CATEGORY_KEY),
});

export const UpdateContactCategorySchema = StoredContactCategorySchema;
export const DeleteContactCategorySchema = z.object({ key: z.string().regex(CONTACT_CATEGORY_KEY) });

export type ContactCategoryNames = z.infer<typeof ContactCategoryNamesSchema>;
export type StoredContactCategory = z.infer<typeof StoredContactCategorySchema>;

export type ContactCategoryActionState =
  | { ok: true }
  | { ok: false; error: 'idle' | 'validation' | 'unauthorized' | 'builtin' | 'in_use' | 'unknown'; fieldErrors?: Record<string, string> };

export const CONTACT_CATEGORY_ACTION_INITIAL: ContactCategoryActionState = { ok: false, error: 'idle' };
