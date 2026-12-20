'use client';

import { useTranslations } from 'next-intl';

import type { AttentionReason } from '../domain/case-attention';

const TONE: Record<AttentionReason, string> = {
  overdue_untouched: 'bg-red-50 text-red-700 border-red-200',
  target_this_week: 'bg-amber-50 text-amber-800 border-amber-200',
  no_target_date: 'bg-amber-50 text-amber-800 border-amber-200',
  open_task: 'bg-neutral-100 text-neutral-700 border-neutral-200',
};

/** Why a case sits in the "needs attention" tab. Renders nothing elsewhere. */
export function AttentionReasonChips({ reasons }: { reasons: ReadonlyArray<AttentionReason> }) {
  const t = useTranslations('dashboard.attentionReasons');
  if (reasons.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {reasons.map((r) => (
        <span
          key={r}
          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap ${TONE[r]}`}
        >
          {t(r)}
        </span>
      ))}
    </span>
  );
}
