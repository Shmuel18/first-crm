'use client';

import { useMemo, useState } from 'react';

import Link from 'next/link';

import { Plus, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { filterClients } from '../domain/client-directory';
import { filterContacts } from '../domain/contact-filter';
import { CONTACT_KINDS, type BankOption, type ClientListItem, type ContactKind, type ContactListItem } from '../types';

import { ClientRow } from './client-row';
import { ContactFormDialog } from './contact-form-dialog';
import { ContactInitials } from './contact-initials';

type Props = {
  contacts: ReadonlyArray<ContactListItem>;
  clients: ReadonlyArray<ClientListItem>;
  selectedId: string | null;
  banks: ReadonlyArray<BankOption>;
};

/** The contacts list: search, a chip per group (clients included), one row per entry linking to its card. */
export function ContactsDirectory({ contacts, clients, selectedId, banks }: Props) {
  const t = useTranslations('contacts');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<ContactKind | 'all' | 'clients'>('all');
  const [open, setOpen] = useState(false);

  const visible = useMemo(
    () => (kind === 'clients' ? [] : filterContacts(contacts, kind, query)),
    [contacts, kind, query],
  );
  const visibleClients = useMemo(
    () => (kind === 'all' || kind === 'clients' ? filterClients(clients, query) : []),
    [clients, kind, query],
  );
  const count = (k: ContactKind): number => contacts.filter((c) => c.kind === k).length;
  const chip = (active: boolean): string =>
    cn(
      'rounded-full border px-3 py-1 text-xs transition',
      active
        ? 'border-brand-gold bg-brand-gold-soft text-brand-gold-text'
        : 'border-neutral-200 text-neutral-600 hover:border-neutral-300',
    );

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-3">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-neutral-900">{t('title')}</h2>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-gold px-3 text-xs font-medium text-brand-black transition hover:bg-brand-gold-hover"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          {t('add')}
        </button>
      </div>
      <label className="relative mb-3 block">
        <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchPlaceholder')}
          className="h-9 w-full rounded-lg border border-neutral-200 ps-8 pe-3 text-sm focus:outline-none focus-visible:border-brand-gold-text"
        />
      </label>
      <div className="mb-2 flex flex-wrap gap-1.5">
        <button type="button" className={chip(kind === 'all')} onClick={() => setKind('all')}>
          {t('all')} {contacts.length + clients.length}
        </button>
        <button type="button" className={chip(kind === 'clients')} onClick={() => setKind('clients')}>
          {t('clients.chip')} {clients.length}
        </button>
        {CONTACT_KINDS.map((k) => (
          <button key={k} type="button" className={chip(kind === k)} onClick={() => setKind(k)}>
            {t(`kindsPlural.${k}`)} {count(k)}
          </button>
        ))}
      </div>
      {visible.length + visibleClients.length === 0 ? (
        <p className="py-6 text-center text-xs text-neutral-500">{t('empty')}</p>
      ) : (
        <ul className="divide-y divide-neutral-100">
          {visible.map((c) => (
            <li key={c.id}>
              <Link
                href={`/contacts?id=${c.id}`}
                scroll={false}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-neutral-50',
                  c.id === selectedId && 'bg-brand-gold-soft hover:bg-brand-gold-soft',
                )}
              >
                <ContactInitials name={c.name} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-neutral-900">{c.name}</span>
                  <span className="block truncate text-xs text-neutral-500">
                    {[c.bankName ?? t(`kinds.${c.kind}`), c.branch && t('branchShort', { branch: c.branch }), t('casesCount', { count: c.activeCases })]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </Link>
            </li>
          ))}
          {visibleClients.map((c) => (
            <ClientRow key={`client-${c.id}`} client={c} selected={c.id === selectedId} />
          ))}
        </ul>
      )}
      <ContactFormDialog
        key={`new-${String(open)}-${kind}`}
        open={open}
        onOpenChange={setOpen}
        contact={null}
        defaultKind={kind === 'all' || kind === 'clients' ? 'banker' : kind}
        banks={banks}
      />
    </div>
  );
}
