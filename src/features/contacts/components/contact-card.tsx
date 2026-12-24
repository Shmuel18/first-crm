'use client';

import { useState, useTransition } from 'react';

import { useRouter } from 'next/navigation';

import { Combine, Link2, Mail, MessageCircle, Pencil, Phone, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { buildWhatsAppLink } from '@/features/borrowers/domain/contact-links';
import { callAction } from '@/lib/actions/call-action';
import { DeskDialButton } from '@/features/pbx/components/desk-dial-button';

import { deleteContactAction } from '../actions/delete-contact';
import { linkContactToCaseAction } from '../actions/link-contact-to-case';
import { mergeContactsAction } from '../actions/merge-contacts';
import type { BankOption, ContactCaseSummary, ContactListItem } from '../types';

import { ContactCasesTable } from './contact-cases-table';
import { useContactCategories } from './contact-categories-context';
import { ContactFormDialog } from './contact-form-dialog';
import { ContactInitials } from './contact-initials';
import { PickFromListDialog, type PickOption } from './pick-from-list-dialog';

type Props = {
  contact: ContactListItem;
  cases: ReadonlyArray<ContactCaseSummary>;
  caseOptions: ReadonlyArray<PickOption>;
  /** Same-group contacts this one can absorb as duplicates. */
  mergeOptions: ReadonlyArray<PickOption>;
  banks: ReadonlyArray<BankOption>;
  canManage: boolean;
};

type Dialog = 'none' | 'edit' | 'link' | 'merge';

/** One contact: details, quick actions, and every case it is on. */
export function ContactCard({ contact, cases, caseOptions, mergeOptions, banks, canManage }: Props) {
  const t = useTranslations('contacts');
  const { labelOf } = useContactCategories();
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog>('none');
  const [pending, startTransition] = useTransition();
  const whatsapp = buildWhatsAppLink(contact.whatsapp ?? contact.phone);
  const linked = new Set(cases.map((c) => c.caseId));
  const subtitle = [contact.role_title ?? labelOf(contact.kind), contact.bankName, contact.branch && t('branchShort', { branch: contact.branch })]
    .filter(Boolean)
    .join(' · ');

  const run = (fn: () => Promise<{ ok: boolean }>, after: () => void): void => {
    startTransition(async () => {
      const res = await callAction(fn);
      if (res.ok) after();
      else toast.error(t('saveFailed'));
    });
  };
  const link = (caseId: string): void =>
    run(() => linkContactToCaseAction(contact.id, caseId), () => {
      setDialog('none');
      router.refresh();
    });
  const merge = (removeId: string): void => {
    const other = mergeOptions.find((o) => o.id === removeId)?.label ?? '';
    if (!window.confirm(t('card.confirmMerge', { other, name: contact.name }))) return;
    run(() => mergeContactsAction(contact.id, removeId), () => {
      setDialog('none');
      router.refresh();
    });
  };
  const remove = (): void => {
    if (!window.confirm(t('confirmDelete', { name: contact.name }))) return;
    run(() => deleteContactAction(contact.id), () => router.push('/contacts'));
  };

  const action = 'inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-200 px-3 text-xs text-neutral-700 transition hover:border-brand-gold-text hover:text-brand-gold-text';

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-start gap-3">
        <ContactInitials name={contact.name} large />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold text-neutral-900">{contact.name}</h2>
          <p className="text-sm text-neutral-500">{subtitle}</p>
        </div>
        <div className="flex w-full justify-end gap-1 sm:w-auto">
          <button type="button" onClick={() => setDialog('edit')} className={action}>
            <Pencil className="size-3.5" aria-hidden="true" />
            {t('form.edit')}
          </button>
          {canManage && mergeOptions.length > 0 && (
            <button type="button" onClick={() => setDialog('merge')} className={action} title={t('card.mergeHint')}>
              <Combine className="size-3.5" aria-hidden="true" />
              {t('card.merge')}
            </button>
          )}
          {canManage && (
            <button type="button" onClick={remove} disabled={pending} aria-label={t('delete')} className="rounded-lg p-2 text-neutral-400 transition hover:bg-red-50 hover:text-red-600">
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        {contact.phone && (
          <a href={`tel:${contact.phone}`} className={action}>
            <Phone className="size-3.5" aria-hidden="true" />
            {t('card.call')}
          </a>
        )}
        <DeskDialButton phone={contact.phone} variant="chip" />
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={action}>
            <MessageCircle className="size-3.5" aria-hidden="true" />
            {t('fields.whatsapp')}
          </a>
        )}
        {contact.email && (
          <a href={`mailto:${contact.email}`} className={action}>
            <Mail className="size-3.5" aria-hidden="true" />
            {t('fields.email')}
          </a>
        )}
      </div>

      <dl className="mb-4 space-y-0.5 text-sm text-neutral-600">
        {contact.phone && <div dir="ltr" className="text-end">{contact.phone}</div>}
        {contact.email && <div dir="ltr" className="text-end break-all">{contact.email}</div>}
        {contact.company && <div>{contact.company}</div>}
        {contact.notes && <div className="whitespace-pre-line">{t('card.note', { note: contact.notes })}</div>}
      </dl>

      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-900">
          {t('card.activeCases', { count: cases.filter((c) => !c.isArchived).length })}
        </h3>
        <button type="button" onClick={() => setDialog('link')} className={action}>
          <Link2 className="size-3.5" aria-hidden="true" />
          {t('card.link')}
        </button>
      </div>
      <ContactCasesTable contactId={contact.id} cases={cases} />

      {dialog === 'edit' && (
        <ContactFormDialog open onOpenChange={() => setDialog('none')} contact={contact} defaultKind={contact.kind} banks={banks} />
      )}
      <PickFromListDialog
        open={dialog === 'link'}
        onOpenChange={() => setDialog('none')}
        title={t('card.link')}
        searchPlaceholder={t('card.searchCase')}
        emptyText={t('card.noMatch')}
        options={caseOptions.filter((o) => !linked.has(o.id))}
        pending={pending}
        onPick={link}
      />
      <PickFromListDialog
        open={dialog === 'merge'}
        onOpenChange={() => setDialog('none')}
        title={t('card.mergeTitle', { name: contact.name })}
        searchPlaceholder={t('searchPlaceholder')}
        emptyText={t('card.noMatch')}
        options={mergeOptions}
        pending={pending}
        onPick={merge}
      />
    </div>
  );
}
