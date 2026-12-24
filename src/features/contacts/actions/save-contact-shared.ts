import 'server-only';

import { getTranslations } from 'next-intl/server';

import { formDataToObject, formDataToValues } from '@/lib/utils/form-data';
import { resolveSchemaErrors } from '@/lib/validators/i18n-errors';

import { isBuiltInKind } from '../domain/contact-categories';
import { ContactFormSchema, type ContactActionState, type ContactFormInput } from '../schemas/contact.schema';
import { readStoredCategories } from '../services/contact-categories.service';

/** Parse + validate a contact form; on failure returns the ready error state. */
export async function parseContactForm(
  formData: FormData,
): Promise<{ ok: true; data: ContactFormInput } | { ok: false; state: ContactActionState }> {
  const values = formDataToValues(formData);
  const parsed = ContactFormSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const fieldErrors = await resolveSchemaErrors(parsed.error);
    return { ok: false, state: { ok: false, error: 'validation', fieldErrors, values } };
  }
  // The kind must be a built-in or one of the office's own categories.
  const kind = parsed.data.kind;
  if (!isBuiltInKind(kind) && !(await readStoredCategories())?.entries.some((e) => e.key === kind)) {
    const t = await getTranslations('common.errors');
    return { ok: false, state: { ok: false, error: 'validation', fieldErrors: { kind: t('invalidEnum') }, values } };
  }
  return { ok: true, data: parsed.data };
}
