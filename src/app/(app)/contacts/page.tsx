import Link from 'next/link';

import { getLocale, getTranslations } from 'next-intl/server';

import { ContactCard } from '@/features/contacts/components/contact-card';
import { ContactsDirectory } from '@/features/contacts/components/contacts-directory';
import {
  listBankOptions,
  listContactCases,
  listContactDirectory,
} from '@/features/contacts/services/contacts.service';
import { listCaseOptions } from '@/features/tasks/services/tasks.service';
import { userHasPermission } from '@/lib/auth/permissions';
import { parseLocale } from '@/lib/i18n/direction';
import { cn } from '@/lib/utils';

type Props = { searchParams: Promise<{ id?: string }> };

/** Every contact the office works with, and the card of the one picked (?id=). */
export default async function ContactsPage({ searchParams }: Props) {
  const { id } = await searchParams;
  const [contacts, banks, canManage, t, tc, locale] = await Promise.all([
    listContactDirectory(),
    listBankOptions(),
    userHasPermission('manage_lookups'),
    getTranslations('contacts'),
    getTranslations('common'),
    getLocale(),
  ]);
  const selected = id ? (contacts.find((c) => c.id === id) ?? null) : null;
  const [cases, caseOptions] = selected
    ? await Promise.all([listContactCases(selected.id, tc('noName')), listCaseOptions(parseLocale(locale))])
    : [[], []];

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div className={cn(selected && 'hidden lg:block')}>
        <ContactsDirectory contacts={contacts} selectedId={selected?.id ?? null} banks={banks} />
      </div>
      {selected ? (
        <div className="space-y-2">
          <Link href="/contacts" className="text-xs text-neutral-500 hover:text-brand-gold-text lg:hidden">
            {t('card.back')}
          </Link>
          <ContactCard
            key={selected.id}
            contact={selected}
            cases={cases}
            caseOptions={caseOptions.map((o) => ({ id: o.id, label: o.label }))}
            mergeOptions={contacts
              .filter((c) => c.kind === selected.kind && c.id !== selected.id)
              .map((c) => ({ id: c.id, label: c.name, hint: c.bankName ?? undefined }))}
            banks={banks}
            canManage={canManage}
          />
        </div>
      ) : (
        <p className="hidden rounded-xl border border-dashed border-neutral-200 p-10 text-center text-sm text-neutral-500 lg:block">
          {t('pickOne')}
        </p>
      )}
    </div>
  );
}
