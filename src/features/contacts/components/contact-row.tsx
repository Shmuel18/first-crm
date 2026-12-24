'use client';

import Link from 'next/link';

import { useTranslations } from 'next-intl';

import { DeskDialButton } from '@/features/pbx/components/desk-dial-button';
import { cn } from '@/lib/utils';

import type { ContactListItem } from '../types';

import { useContactCategories } from './contact-categories-context';
import { ContactInitials } from './contact-initials';

type Props = { contact: ContactListItem; selected: boolean };

/** A professional contact in the list: links to their card, with a desk-phone dial beside it. */
export function ContactRow({ contact: c, selected }: Props) {
  const t = useTranslations('contacts');
  const { labelOf } = useContactCategories();
  return (
    <li className="flex items-center gap-1">
      <Link
        href={`/contacts?id=${c.id}`}
        scroll={false}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-neutral-50',
          selected && 'bg-brand-gold-soft hover:bg-brand-gold-soft',
        )}
      >
        <ContactInitials name={c.name} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-neutral-900">{c.name}</span>
          <span className="block truncate text-xs text-neutral-500">
            {[c.bankName ?? labelOf(c.kind), c.branch && t('branchShort', { branch: c.branch }), t('casesCount', { count: c.activeCases })]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
      </Link>
      <DeskDialButton phone={c.phone} />
    </li>
  );
}
