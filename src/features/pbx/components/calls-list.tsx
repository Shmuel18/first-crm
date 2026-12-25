import Link from 'next/link';

import { Phone, PhoneForwarded, PhoneIncoming, PhoneMissed, PhoneOff, PhoneOutgoing } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { CallKind, CallRowView } from '../domain/format-call';

import { DeskDialButton } from './desk-dial-button';

const ICON: Record<CallKind, typeof Phone> = {
  incoming: PhoneIncoming,
  outgoing: PhoneOutgoing,
  missed: PhoneMissed,
  unanswered_out: PhoneMissed,
  ongoing: Phone,
  internal: PhoneForwarded,
  internal_missed: PhoneOff,
};

/** Who the "agent" is depends on the call: who answered, whose phone rang,
 *  or who dialled out. */
const AGENT_KEY = {
  incoming: 'agentAnswered',
  missed: 'agentRang',
  outgoing: 'agentCalled',
  unanswered_out: 'agentCalled',
  ongoing: 'agent',
  internal: 'agent',
  internal_missed: 'agent',
} as const satisfies Record<CallKind, string>;

type Props = { rows: ReadonlyArray<CallRowView>; showClient?: boolean };

/** Rows of PBX calls (case dialog + the owner's calls screen). Rendering only. */
export function CallsList({ rows, showClient = false }: Props) {
  const t = useTranslations('pbx');
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-neutral-500">{t('noCalls')}</p>;
  }
  return (
    <ul className="divide-y divide-neutral-100">
      {rows.map((c) => {
        const Icon = ICON[c.kind];
        const bad = c.kind === 'missed' || c.kind === 'unanswered_out' || c.kind === 'internal_missed';
        return (
          <li key={c.callId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <Icon className={`size-4 shrink-0 ${bad ? 'text-red-600' : 'text-neutral-500'}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-neutral-900">
                <span>{t(`kind.${c.kind}`)}</span>
                {c.internal ? (
                  <span className="text-xs font-normal text-neutral-700">
                    {t('internalPair', {
                      from: c.internal.from ?? t('internalUnknown'),
                      to: c.internal.to ?? t('internalUnknown'),
                    })}
                  </span>
                ) : showClient &&
                  (c.client ? (
                    <Link href={`/cases/${c.client.caseId}`} className="text-brand-gold-text hover:underline">
                      {c.client.name}
                    </Link>
                  ) : (
                    <span className="text-xs font-normal text-neutral-500">{t('unknown')}</span>
                  ))}
              </div>
              <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-neutral-500">
                <span>{c.timeLabel}</span>
                {c.durationLabel && (
                  <span className="tabular-nums">{t('durationLabel', { duration: c.durationLabel })}</span>
                )}
                {c.agent && !c.internal && <span>{t(AGENT_KEY[c.kind], { name: c.agent })}</span>}
                {c.forwarded && (
                  <span className="text-neutral-700">
                    {c.forwarded.name
                      ? t('forwardedToName', { name: c.forwarded.name })
                      : t('forwardedTo')}
                    {!c.forwarded.name && c.forwarded.phone && (
                      <span dir="ltr" className="ms-1 tabular-nums">
                        {c.forwarded.phone}
                      </span>
                    )}
                  </span>
                )}
                {c.phone && (
                  <a href={`tel:${c.phone}`} dir="ltr" className="tabular-nums hover:underline">
                    {c.phone}
                  </a>
                )}
                {c.phone && !c.internal && <DeskDialButton phone={c.phone} />}
              </div>
            </div>
            {c.recordingUrl && (
              <audio controls preload="none" src={c.recordingUrl} className="h-9 w-full sm:w-72" />
            )}
          </li>
        );
      })}
    </ul>
  );
}
