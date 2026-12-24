import { describe, expect, it } from 'vitest';

import { CONTACT_KINDS } from '../types';

import { categoryLabel, resolveContactCategories } from './contact-categories';

const names = Object.fromEntries(CONTACT_KINDS.map((k) => [k, { label: k, plural: `${k}s` }])) as Parameters<
  typeof resolveContactCategories
>[1];

describe('resolveContactCategories', () => {
  it('lists built-ins, then custom, with "other" last', () => {
    const out = resolveContactCategories(
      [{ key: 'mortgage_advisor', label_he: 'יועץ', plural_he: 'יועצים', label_en: null, plural_en: null }],
      names,
      'he',
    );
    expect(out.map((c) => c.key).slice(-2)).toEqual(['mortgage_advisor', 'other']);
    expect(out).toHaveLength(CONTACT_KINDS.length + 1);
  });

  it('applies a rename to a built-in and falls back to Hebrew in English', () => {
    const out = resolveContactCategories(
      [{ key: 'referrer', label_he: 'מפנה', plural_he: 'מפנים', label_en: null, plural_en: null }],
      names,
      'en',
    );
    expect(out.find((c) => c.key === 'referrer')).toMatchObject({ label: 'מפנה', plural: 'מפנים', builtIn: true });
  });

  it('reads an unknown key as "other"', () => {
    expect(categoryLabel(resolveContactCategories([], names, 'he'), 'gone')).toBe('other');
  });
});
