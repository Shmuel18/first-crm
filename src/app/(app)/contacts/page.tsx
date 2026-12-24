import Link from 'next/link';

import { getLocale, getTranslations } from 'next-intl/server';

import { ClientCard } from '@/features/contacts/components/client-card';
import { ContactCategoriesProvider } from '@/features/contacts/components/contact-categories-context';
import { ContactCard } from '@/features/contacts/components/contact-card';
import { ContactsDirectory } from '@/features/contacts/components/contacts-directory';
import {
  listBankOptions,
  listContactCases,
  listContactDirectory,
} from '@/features/contacts/services/contacts.service';
import { listClientDirectory } from '@/features/contacts/services/clients-directory.service';
import { listContactCategories } from '@/features/contacts/services/contact-categories.service';
import { listCaseOptions } from '@/features/tasks/services/tasks.service';
import { userHasPermission } from '@/lib/auth/permissions';
import { parseLocale } from '@/lib/i18n/direction';
import { cn } from '@/lib/utils';

type Props = { searchParams: Promise<{ id?: string; client?: string }> };

/** Every contact and client the office works with, and the card of the one picked (?id= / ?client=). */
export default async function ContactsPage({ searchParams }: Props) {
  const { id, client } = await searchParams;
  const tc = await getTranslations('common');
  const [contacts, categories, clients, banks, canManage, t, locale] = await Promise.all([
    listContactDirectory(),
    listContactCategories(),
    listClientDirectory(tc('noName')),
    listBankOptions(),
    userHasPermission('manage_lookups'),
    getTranslations('contacts'),
    getLocale(),
  ]);
  const selected = id ? (contacts.find((c) => c.id === id) ?? null) : null;
  const selectedClient = !selected && client ? (clients.find((c) => c.borrowerIds.includes(client)) ?? null) : null;
  const [cases, caseOptions] = selected
    ? await Promise.all([listContactCases(selected.id, tc('noName')), listCaseOptions(parseLocale(locale))])
    : [[], []];

  return (
    <ContactCategoriesProvider categories={categories}>
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div className={cn((selected || selectedClient) && 'hidden lg:block')}>
        <ContactsDirectory
          contacts={contacts}
          clients={clients}
          selectedId={selected?.id ?? selectedClient?.id ?? null}
          banks={banks}
        />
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
      ) : selectedClient ? (
        <div className="space-y-2">
          <Link href="/contacts" className="text-xs text-neutral-500 hover:text-brand-gold-text lg:hidden">
            {t('card.back')}
          </Link>
          <ClientCard key={selectedClient.id} client={selectedClient} />
        </div>
      ) : (
        <p className="hidden rounded-xl border border-dashed border-neutral-200 p-10 text-center text-sm text-neutral-500 lg:block">
          {t('pickOne')}
        </p>
      )}
    </div>
    </ContactCategoriesProvider>
  );
}
