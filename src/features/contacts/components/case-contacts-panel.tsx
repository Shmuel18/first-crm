'use client';

import { useState, useTransition } from 'react';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Plus, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { callAction } from '@/lib/actions/call-action';

import { linkContactToCaseAction } from '../actions/link-contact-to-case';
import { unlinkContactFromCaseAction } from '../actions/unlink-contact-from-case';

import { ContactInitials } from './contact-initials';
import { PickFromListDialog, type PickOption } from './pick-from-list-dialog';

type OnCase = { id: string; name: string; label: string; explicit: boolean };
type Props = {
  caseId: string;
  contacts: ReadonlyArray<OnCase>;
  options: ReadonlyArray<PickOption>;
  canEdit: boolean;
};

/** The contacts on a case as chips that open their card, plus add / remove. */
export function CaseContactsPanel({ caseId, contacts, options, canEdit }: Props) {
  const t = useTranslations('contacts.onCase');
  const tc = useTranslations('contacts.card');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean }>): void => {
    startTransition(async () => {
      const res = await callAction(fn);
      if (res.ok) {
        setOpen(false);
        router.refresh();
      } else toast.error(tc('linkFailed'));
    });
  };

  return (
    <div className="space-y-3">
      {contacts.length === 0 ? (
        <p className="text-xs text-neutral-500">{t('empty')}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {contacts.map((c) => (
            <li key={c.id} className="flex items-center gap-1 rounded-full border border-neutral-200 bg-white py-1 ps-1 pe-2">
              <Link href={`/contacts?id=${c.id}`} className="flex items-center gap-2 text-sm hover:text-brand-gold-text">
                <ContactInitials name={c.name} />
                <span className="font-medium">{c.name}</span>
                <span className="text-xs text-neutral-500">{c.label}</span>
              </Link>
              {canEdit && c.explicit && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => unlinkContactFromCaseAction(c.id, caseId))}
                  aria-label={t('remove')}
                  title={t('remove')}
                  className="rounded-full p-1 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-neutral-200 px-3 text-xs text-neutral-700 transition hover:border-brand-gold-text hover:text-brand-gold-text"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          {t('add')}
        </button>
      )}
      <PickFromListDialog
        open={open}
        onOpenChange={setOpen}
        title={t('pickTitle')}
        searchPlaceholder={t('add')}
        emptyText={tc('noMatch')}
        options={options}
        pending={pending}
        onPick={(id) => run(() => linkContactToCaseAction(id, caseId))}
      />
    </div>
  );
}
