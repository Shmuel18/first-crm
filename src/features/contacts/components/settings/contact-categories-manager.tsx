'use client';

import { useState } from 'react';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { EditableContactCategory } from '../../types';

import { ContactCategoryDialog } from './contact-category-dialog';
import { ContactCategoryRow } from './contact-category-row';

type Props = { categories: ReadonlyArray<EditableContactCategory>; counts: Readonly<Record<string, number>> };

/** Settings → Contact categories: the list, with add and rename. */
export function ContactCategoriesManager({ categories, counts }: Props) {
  const t = useTranslations('settings.contactCategories');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<EditableContactCategory | null>(null);

  const openDialog = (c: EditableContactCategory | null): void => {
    setEditing(c);
    setOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => openDialog(null)}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-gold px-4 text-sm font-medium text-brand-black transition hover:bg-brand-gold-dark"
        >
          <Plus className="size-4" aria-hidden="true" />
          {t('new')}
        </button>
      </div>
      <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200 bg-white">
        {categories.map((c) => (
          <ContactCategoryRow key={c.key} category={c} count={counts[c.key] ?? 0} onEdit={openDialog} />
        ))}
      </ul>
      {open && (
        <ContactCategoryDialog key={editing?.key ?? 'new'} open onOpenChange={setOpen} category={editing} />
      )}
    </div>
  );
}
