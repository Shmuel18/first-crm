'use client';

import { useTransition } from 'react';

import { Pencil, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { callAction } from '@/lib/actions/call-action';

import { deleteContactCategoryAction } from '../../actions/delete-contact-category';

import type { EditableContactCategory } from '../../types';

type Props = { category: EditableContactCategory; count: number; onEdit: (c: EditableContactCategory) => void };

/** One category: its names, how many contacts use it, rename and (custom only) delete. */
export function ContactCategoryRow({ category: c, count, onEdit }: Props) {
  const t = useTranslations('settings.contactCategories');
  const tc = useTranslations('common');
  const [pending, startTransition] = useTransition();

  const remove = (): void => {
    if (!window.confirm(t('deleteConfirm', { name: c.plural_he }))) return;
    startTransition(async () => {
      const res = await callAction(() => deleteContactCategoryAction({ key: c.key }));
      if (res.ok) toast.success(t('toast.deleted'));
      else toast.error(t(res.error === 'in_use' ? 'toast.inUse' : 'toast.failed'));
    });
  };

  return (
    <li className="flex items-center gap-3 px-4 py-3 hover:bg-neutral-50/60">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium text-neutral-900">{c.plural_he}</p>
          <span className="text-xs text-neutral-500">{t('single', { name: c.label_he })}</span>
          {c.builtIn && (
            <span className="rounded-full bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-500">{t('builtIn')}</span>
          )}
        </div>
        <p className="truncate text-xs text-neutral-500">
          {[c.plural_en, t('count', { count })].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => onEdit(c)}
          aria-label={`${tc('edit')} — ${c.plural_he}`}
          className="flex size-8 items-center justify-center rounded-md text-neutral-600 transition hover:bg-neutral-100 hover:text-brand-gold-text"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </button>
        {!c.builtIn && (
          <button
            type="button"
            onClick={remove}
            disabled={pending}
            aria-label={`${tc('delete')} — ${c.plural_he}`}
            className="flex size-8 items-center justify-center rounded-md text-neutral-600 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  );
}
