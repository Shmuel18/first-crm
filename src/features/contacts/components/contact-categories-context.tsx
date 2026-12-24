'use client';

import { createContext, useContext, type ReactNode } from 'react';

import { categoryLabel } from '../domain/contact-categories';

import type { ContactCategory } from '../types';

type Value = { categories: ReadonlyArray<ContactCategory>; labelOf: (key: string) => string };

const Ctx = createContext<Value>({ categories: [], labelOf: (key) => key });

/** The office's contact categories (names resolved on the server) for the contacts screens. */
export function ContactCategoriesProvider({ categories, children }: { categories: ReadonlyArray<ContactCategory>; children: ReactNode }) {
  return <Ctx.Provider value={{ categories, labelOf: (key) => categoryLabel(categories, key) }}>{children}</Ctx.Provider>;
}

export function useContactCategories(): Value {
  return useContext(Ctx);
}
