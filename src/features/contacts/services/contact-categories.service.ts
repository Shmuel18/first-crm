import 'server-only';

import { getLocale, getTranslations } from 'next-intl/server';

import { parseLocale } from '@/lib/i18n/direction';
import { createClient } from '@/lib/supabase/server';

import { resolveContactCategories } from '../domain/contact-categories';
import { StoredContactCategorySchema, type StoredContactCategory } from '../schemas/contact-category.schema';
import { CONTACT_KINDS, type BuiltInContactKind, type ContactCategory, type EditableContactCategory } from '../types';

/** The office's stored category entries (office_settings.contact_categories), bad entries dropped. */
export async function readStoredCategories(): Promise<{ id: number; entries: StoredContactCategory[] } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('office_settings').select('id, contact_categories').limit(1).maybeSingle();
  if (error || !data) {
    console.error('[contacts] categories read failed', error?.code);
    return null;
  }
  const raw = Array.isArray(data.contact_categories) ? data.contact_categories : [];
  const entries = raw.flatMap((e) => {
    const parsed = StoredContactCategorySchema.safeParse(e);
    return parsed.success ? [parsed.data] : [];
  });
  return { id: data.id, entries };
}

/** Every category in display order, names resolved for the current locale. */
export async function listContactCategories(): Promise<ContactCategory[]> {
  const [stored, t, locale] = await Promise.all([readStoredCategories(), getTranslations('contacts'), getLocale()]);
  const builtIn = Object.fromEntries(
    CONTACT_KINDS.map((k) => [k, { label: t(`kinds.${k}`), plural: t(`kindsPlural.${k}`) }]),
  ) as Record<BuiltInContactKind, { label: string; plural: string }>; // keys are exactly CONTACT_KINDS
  return resolveContactCategories(stored?.entries ?? [], builtIn, parseLocale(locale));
}

/** Settings → Contact categories: every category with its names in both languages, for editing. */
export async function listEditableCategories(): Promise<EditableContactCategory[]> {
  const [stored, he, en] = await Promise.all([
    readStoredCategories(),
    getTranslations({ locale: 'he', namespace: 'contacts' }),
    getTranslations({ locale: 'en', namespace: 'contacts' }),
  ]);
  const entries = stored?.entries ?? [];
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const builtIn = Object.fromEntries(
    CONTACT_KINDS.map((k) => [k, { label: he(`kinds.${k}`), plural: he(`kindsPlural.${k}`) }]),
  ) as Record<BuiltInContactKind, { label: string; plural: string }>; // keys are exactly CONTACT_KINDS
  return resolveContactCategories(entries, builtIn, 'he').map((c) => {
    const e = byKey.get(c.key);
    if (e) return { ...e, builtIn: c.builtIn };
    // Not renamed yet: a built-in still on its translated names.
    const k = c.key as BuiltInContactKind; // only built-ins can lack a stored entry
    return { key: k, builtIn: true, label_he: he(`kinds.${k}`), plural_he: he(`kindsPlural.${k}`), label_en: en(`kinds.${k}`), plural_en: en(`kindsPlural.${k}`) };
  });
}
