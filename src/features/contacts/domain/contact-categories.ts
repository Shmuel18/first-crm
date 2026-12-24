import { CONTACT_KINDS, type BuiltInContactKind, type ContactCategory } from '../types';

import type { StoredContactCategory } from '../schemas/contact-category.schema';

type Names = { label: string; plural: string };

export function isBuiltInKind(key: string): key is BuiltInContactKind {
  return (CONTACT_KINDS as readonly string[]).includes(key);
}

function namesOf(entry: StoredContactCategory, locale: 'he' | 'en'): Names {
  return locale === 'en'
    ? { label: entry.label_en || entry.label_he, plural: entry.plural_en || entry.plural_he }
    : { label: entry.label_he, plural: entry.plural_he };
}

/**
 * The office's categories in display order: built-ins (renamed where the office
 * stored names for them), then its own, with "other" kept last.
 */
export function resolveContactCategories(
  stored: ReadonlyArray<StoredContactCategory>,
  builtInNames: Readonly<Record<BuiltInContactKind, Names>>,
  locale: 'he' | 'en',
): ContactCategory[] {
  const byKey = new Map(stored.map((e) => [e.key, e]));
  const builtIn = (k: BuiltInContactKind): ContactCategory => {
    const e = byKey.get(k);
    return { key: k, builtIn: true, ...(e ? namesOf(e, locale) : builtInNames[k]) };
  };
  const custom = stored.filter((e) => !isBuiltInKind(e.key)).map((e) => ({ key: e.key, builtIn: false, ...namesOf(e, locale) }));
  return [...CONTACT_KINDS.filter((k) => k !== 'other').map(builtIn), ...custom, builtIn('other')];
}

/** Display name for a contact's kind; an unknown (deleted) key reads as "other". */
export function categoryLabel(categories: ReadonlyArray<ContactCategory>, key: string): string {
  const hit = categories.find((c) => c.key === key) ?? categories.find((c) => c.key === 'other');
  return hit?.label ?? key;
}
