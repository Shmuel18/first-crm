import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { CaseBlock } from '@/features/cases/components/case-block';

import { callKind, formatCallDuration, formatCallTime, type CallKind } from '../domain/format-call';
import { phoneMatchKey } from '../domain/pbx-call-event';
import { listCallsForPhones } from '../services/pbx-calls.service';

type Props = { phones: ReadonlyArray<string | null> };

const ICON: Record<CallKind, typeof Phone> = {
  incoming: PhoneIncoming,
  outgoing: PhoneOutgoing,
  missed: PhoneMissed,
  unanswered_out: PhoneMissed,
  ongoing: Phone,
};

/**
 * Client page: every PBX call (mig 263) with one of the case's borrower
 * numbers, newest first, with the recording inline. Rendered only on a case
 * page the user can already open; hidden when there are no calls.
 */
export async function CaseCallsBlock({ phones }: Props) {
  const keys = [...new Set(phones.flatMap((p) => (p ? [phoneMatchKey(p)] : [])))].filter(
    (k): k is string => k !== null,
  );
  const calls = await listCallsForPhones(keys);
  if (calls.length === 0) return null;

  const [t, locale] = await Promise.all([getTranslations('pbx'), getLocale()]);

  return (
    <CaseBlock
      title={t('callsTitle')}
      icon={<Phone />}
      fullWidth
      rightSlot={<span className="text-xs text-neutral-500">{t('callsCount', { count: calls.length })}</span>}
    >
      <ul className="divide-y divide-neutral-100">
        {calls.map((c) => {
          const kind = callKind(c);
          const Icon = ICON[kind];
          const bad = kind === 'missed' || kind === 'unanswered_out';
          return (
            <li key={c.call_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <Icon className={`size-4 shrink-0 ${bad ? 'text-red-600' : 'text-neutral-500'}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-neutral-900">{t(`kind.${kind}`)}</div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-neutral-500">
                  <span>{formatCallTime(c.started_at, locale)}</span>
                  {c.duration_sec !== null && c.duration_sec > 0 && (
                    <span dir="ltr" className="tabular-nums">{formatCallDuration(c.duration_sec)}</span>
                  )}
                  {c.agent && <span>{t('agent', { name: c.agent })}</span>}
                  <span dir="ltr" className="tabular-nums">{c.external_phone}</span>
                </div>
              </div>
              {c.recording_url?.startsWith('https://') && (
                <audio controls preload="none" src={c.recording_url} className="h-9 w-full sm:w-72" />
              )}
            </li>
          );
        })}
      </ul>
    </CaseBlock>
  );
}
