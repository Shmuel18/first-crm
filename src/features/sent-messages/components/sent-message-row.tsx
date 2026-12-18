'use client';

import { useState } from 'react';

import Link from 'next/link';

import { ChevronDown, Mail, MessageCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import type { SentMessage } from '../types';

type Props = { message: SentMessage; showSender: boolean; when: string };

/** One outgoing message: who / what / when, expandable to the full text. */
export function SentMessageRow({ message: m, showSender, when }: Props): React.ReactElement {
  const t = useTranslations('sentMessages');
  const ta = useTranslations('caseActivity');
  const [open, setOpen] = useState(false);
  const Icon = m.channel === 'whatsapp' ? MessageCircle : Mail;

  return (
    <li className="rounded-xl border border-neutral-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-full border',
            m.channel === 'whatsapp'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-brand-gold/40 bg-brand-gold-soft text-brand-gold-text',
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <Link
              href={`/cases/${m.caseId}`}
              className="hover:text-brand-gold-text font-semibold text-neutral-900 hover:underline"
            >
              {m.clientLabel || t('unknownClient')}
            </Link>
            <span className="text-xs text-neutral-500">{when}</span>
          </div>
          <p className="mt-0.5 text-sm break-words text-neutral-800">{m.subject}</p>
          <p className="mt-1 text-xs text-neutral-500">
            {ta(`events.${m.channel}_${m.kind}`)}
            {m.recipient && (
              <>
                <span className="text-neutral-300"> · </span>
                <span dir="ltr">{m.recipient}</span>
              </>
            )}
            {showSender && (
              <>
                <span className="text-neutral-300"> · </span>
                {t('sentBy', { name: m.senderName ?? t('unknownSender') })}
              </>
            )}
          </p>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="text-brand-gold-text focus-visible:ring-brand-gold-text/40 mt-2 inline-flex items-center gap-1 rounded text-xs font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
          >
            <ChevronDown
              className={cn('size-3.5 transition', open && 'rotate-180')}
              aria-hidden="true"
            />
            {open ? ta('hideContent') : ta('showContent')}
          </button>
          {open && (
            <p className="border-brand-gold/40 bg-brand-gold-soft/60 mt-2 rounded-md border-s-2 px-3 py-2 text-sm break-words whitespace-pre-wrap text-neutral-700">
              {m.body}
            </p>
          )}
        </div>
      </div>
    </li>
  );
}
