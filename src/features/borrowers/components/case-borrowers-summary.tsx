'use client';

import { Mail, MessageCircle, Phone } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { formatPersonName } from '@/lib/utils/person-name';
import { DeskDialButton } from '@/features/pbx/components/desk-dial-button';

import { buildMailLink, buildTelLink, buildWhatsAppLink } from '../domain/contact-links';

import { QuickIconLink } from './borrower-contact-actions';
import { CopyValueButton } from './copy-value-button';

import type { BorrowerRow, RoleInCase } from '../types';

type SummaryBorrower = { borrower: BorrowerRow; role_in_case: RoleInCase; is_primary: boolean };

/** How many borrowers the top-of-page strip shows (Kaufman: "the two borrowers"). */
const SHOWN = 2;

/**
 * Read-only "who is this client" strip at the top of the case page (Kaufman,
 * 2026-12): name, ID and contact of the first two borrowers side by side.
 * Editing stays in the borrowers block below — this only surfaces the
 * essentials without scrolling.
 */
export function CaseBorrowersSummary({ borrowers }: { borrowers: ReadonlyArray<SummaryBorrower> }) {
  const shown = borrowers.slice(0, SHOWN);
  if (shown.length === 0) return null;
  return (
    // Side by side even on a phone (Kaufman's ask); each row stacks its label
    // over its value below sm so the narrow columns still fit.
    <div className={`grid gap-2 sm:gap-3 ${shown.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {shown.map((row) => (
        <SummaryCard key={row.borrower.id} row={row} />
      ))}
    </div>
  );
}

function SummaryCard({ row }: { row: SummaryBorrower }) {
  const t = useTranslations('case.borrower');
  const tc = useTranslations('common');
  const { borrower } = row;
  const name = formatPersonName(borrower.first_name, borrower.last_name) || tc('noName');
  const role = row.is_primary ? `${t(row.role_in_case)} ${t('primarySuffix')}` : t(row.role_in_case);
  const waLink = buildWhatsAppLink(borrower.phone);
  const telLink = buildTelLink(borrower.phone);
  const mailLink = buildMailLink(borrower.email);

  return (
    <section className="rounded-2xl border border-neutral-200 border-t-[3px] border-t-brand-gold bg-white px-3 py-3 sm:px-5 sm:py-4">
      <p className="text-xs font-semibold text-brand-gold-text">{role}</p>
      <h2 className="mt-0.5 mb-2 font-display text-base font-bold sm:text-xl text-brand-black">{name}</h2>
      <dl className="divide-y divide-neutral-100 text-sm">
        <Row label={t('id')} value={borrower.national_id} />
        <Row
          label={t('phone')}
          value={borrower.phone}
          actions={
            <>
              {waLink && telLink && (
                <>
                  <QuickIconLink href={waLink} label={t('whatsapp')} icon={MessageCircle} accent="emerald" external />
                  <QuickIconLink href={telLink} label={t('call')} icon={Phone} accent="neutral" />
                  <DeskDialButton phone={borrower.phone} />
                </>
              )}
              {borrower.phone && <CopyValueButton value={borrower.phone} />}
            </>
          }
        />
        <Row
          label={t('email')}
          value={borrower.email}
          actions={
            <>
              {mailLink && (
                <QuickIconLink href={mailLink} label={t('sendEmail')} icon={Mail} accent="neutral" />
              )}
              {borrower.email && <CopyValueButton value={borrower.email} />}
            </>
          }
        />
      </dl>
    </section>
  );
}

function Row({ label, value, actions }: { label: string; value: string | null; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <dt className="shrink-0 text-xs text-neutral-500 sm:text-sm">{label}</dt>
      {/* Phones show the whole value (wrapping a long email) with the action
        icons on their own line; from sm the icons sit beside the value. */}
      <dd className="flex min-w-0 flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:gap-1">
        {/* LTR run so digits / addresses never bidi-reorder inside RTL. */}
        <bdi dir="ltr" className="max-w-full break-all font-semibold text-neutral-900 sm:truncate sm:break-normal">
          {value || <span className="font-normal text-neutral-400">—</span>}
        </bdi>
        {value ? <span className="-ms-1.5 flex items-center gap-0.5 sm:ms-0">{actions}</span> : null}
      </dd>
    </div>
  );
}
