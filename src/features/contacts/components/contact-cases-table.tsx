'use client';

import { useState, useTransition } from 'react';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { CaseStatusBadge } from '@/features/cases/components/case-status-badge';
import { callAction } from '@/lib/actions/call-action';

import { unlinkContactFromCaseAction } from '../actions/unlink-contact-from-case';
import { daysSince } from '../domain/contact-cases';
import type { ContactCaseSummary } from '../types';

type Props = { contactId: string; cases: ReadonlyArray<ContactCaseSummary> };

/** The contact's open cases with stage + last update; closed ones fold away. */
export function ContactCasesTable({ contactId, cases }: Props) {
  const t = useTranslations('contacts.card');
  const router = useRouter();
  const [showClosed, setShowClosed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [now] = useState(() => new Date());
  const open = cases.filter((c) => !c.isArchived);
  const closed = cases.filter((c) => c.isArchived);
  const rows = showClosed ? [...open, ...closed] : open;

  const unlink = (caseId: string): void => {
    startTransition(async () => {
      const res = await callAction(() => unlinkContactFromCaseAction(contactId, caseId));
      if (res.ok) router.refresh();
      else toast.error(t('linkFailed'));
    });
  };

  const updated = (iso: string): string => {
    const days = daysSince(iso, now);
    return days === 0 ? t('today') : days === 1 ? t('yesterday') : t('daysAgo', { days });
  };

  return (
    <div>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-xs text-neutral-500">{t('noCases')}</p>
      ) : (
        <ul className="divide-y divide-neutral-100">
          {rows.map((c) => (
            <li key={c.caseId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
              <Link href={`/cases/${c.caseId}`} className="min-w-40 flex-1 font-medium text-neutral-900 hover:text-brand-gold-text">
                {c.clientLabel} <span className="text-xs font-normal text-neutral-500">· {c.caseNumber}</span>
              </Link>
              <CaseStatusBadge name={c.statusName} color={c.statusColor} />
              <span className="w-24 text-xs text-neutral-500">{updated(c.updatedAt)}</span>
              {c.explicit && (
                <button
                  type="button"
                  onClick={() => unlink(c.caseId)}
                  disabled={pending}
                  aria-label={t('unlink')}
                  title={t('unlink')}
                  className="rounded p-1 text-neutral-400 transition hover:bg-red-50 hover:text-red-600"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {closed.length > 0 && (
        <button
          type="button"
          onClick={() => setShowClosed((v) => !v)}
          className="mt-2 text-xs text-neutral-500 hover:text-brand-gold-text"
        >
          {showClosed ? t('hideClosed') : t('showClosed', { count: closed.length })}
        </button>
      )}
    </div>
  );
}
