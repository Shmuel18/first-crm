'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Check, PhoneMissed, UserPlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { LeadFormDialog } from '@/features/leads/components/lead-form-dialog';
import { DeskDialButton } from '@/features/pbx/components/desk-dial-button';

import { markMissedCallHandledAction } from '../actions/mark-missed-call-handled';
import type { CallMatch } from '../domain/missed-calls';

export type MissedCallRow = {
  phone: string;
  count: number;
  lastAtLabel: string;
  match: CallMatch | null;
};

type Assignee = { id: string; first_name: string | null; last_name: string | null };

type Props = { rows: ReadonlyArray<MissedCallRow>; assignees: ReadonlyArray<Assignee> };

const BTN =
  'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition';

export function MissedCallsList({ rows, assignees }: Props) {
  const t = useTranslations('pbx');
  const router = useRouter();
  // Optimistic: a handled number disappears at once; refresh re-syncs.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [leadFor, setLeadFor] = useState<string | null>(null);

  async function markHandled(phone: string): Promise<void> {
    setHidden((prev) => new Set(prev).add(phone));
    const res = await markMissedCallHandledAction(phone);
    if (!res.ok) {
      setHidden((prev) => {
        const next = new Set(prev);
        next.delete(phone);
        return next;
      });
      toast.error(t('handledFailed'));
      return;
    }
    router.refresh();
  }

  const visible = rows.filter((r) => !hidden.has(r.phone));
  if (visible.length === 0) return null;

  return (
    <section className="mx-4 my-3 rounded-xl border border-red-200 bg-red-50/40 md:mx-6">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 pt-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
          <PhoneMissed className="size-4 text-red-600" aria-hidden />
          {t('missedTitle')}
          <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] text-white tabular-nums">
            {visible.length}
          </span>
        </h2>
        <p className="text-xs text-neutral-500">{t('missedHint')}</p>
      </header>
      <ul className="divide-y divide-red-100 px-4 pb-1">
        {visible.map((r) => (
          <li key={r.phone} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
            <div className="min-w-0 flex-1">
              <a href={`tel:${r.phone}`} dir="ltr" className="text-sm font-medium text-neutral-900 tabular-nums hover:underline">
                {r.phone}
              </a>
              <DeskDialButton phone={r.phone} className="ms-1 align-middle" />
              <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-neutral-500">
                <span>{r.lastAtLabel}</span>
                {r.count > 1 && <span>{t('times', { count: r.count })}</span>}
                {r.match?.kind === 'client' ? (
                  <Link href={`/cases/${r.match.caseId}`} className="font-medium text-brand-gold-text hover:underline">
                    {t('client', { name: r.match.name })}
                  </Link>
                ) : r.match?.kind === 'lead' ? (
                  <span className="font-medium text-neutral-700">{t('lead', { name: r.match.name })}</span>
                ) : (
                  <span>{t('unknown')}</span>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              {!r.match && (
                <button type="button" className={BTN} onClick={() => setLeadFor(r.phone)}>
                  <UserPlus className="size-3.5" aria-hidden />
                  {t('createLead')}
                </button>
              )}
              <button type="button" className={BTN} onClick={() => void markHandled(r.phone)}>
                <Check className="size-3.5" aria-hidden />
                {t('handled')}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <LeadFormDialog
        // Remount per number so the prefilled phone is fresh each time.
        key={leadFor ?? 'none'}
        open={leadFor !== null}
        onOpenChange={(open) => {
          if (!open) setLeadFor(null);
        }}
        assignees={assignees}
        initialPhone={leadFor ?? undefined}
        onCreated={() => {
          if (leadFor) void markHandled(leadFor);
        }}
      />
    </section>
  );
}
