'use client';

import Link from 'next/link';

import { useTranslations } from 'next-intl';

import { DeskDialButton } from '@/features/pbx/components/desk-dial-button';
import { cn } from '@/lib/utils';

import type { ClientListItem } from '../types';

import { ContactInitials } from './contact-initials';

type Props = { client: ClientListItem; selected: boolean };

/** A client in the contacts list: links to their card, with a desk-phone dial beside it. */
export function ClientRow({ client, selected }: Props) {
  const t = useTranslations('contacts');
  return (
    <li className="flex items-center gap-1">
      <Link
        href={`/contacts?client=${client.id}`}
        scroll={false}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-neutral-50',
          selected && 'bg-brand-gold-soft hover:bg-brand-gold-soft',
        )}
      >
        <ContactInitials name={client.name} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-neutral-900">{client.name}</span>
          <span className="block truncate text-xs text-neutral-500">
            {[t('clients.subtitle'), client.phone, t('casesCount', { count: client.activeCases })].filter(Boolean).join(' · ')}
          </span>
        </span>
      </Link>
      <DeskDialButton phone={client.phone ?? client.landline} />
    </li>
  );
}
