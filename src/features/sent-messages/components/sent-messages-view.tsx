'use client';

import { useMemo } from 'react';

import { Search } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { parseAsString, parseAsStringEnum, useQueryState } from 'nuqs';

import { Input } from '@/components/ui/input';

import { SentMessageRow } from './sent-message-row';
import { filterSentMessages } from '../domain/filter-sent-messages';
import type { SentMessagesData } from '../types';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayOrNull = (v: string | null): string | null => (v && DAY.test(v) ? v : null);
const FIELD =
  'h-9 rounded-md border border-neutral-200 bg-white px-2 text-sm text-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold-text/40';

/** Office-wide list of outgoing client messages, filtered in the URL (nuqs). */
export function SentMessagesView({
  messages,
  scope,
  truncated,
}: SentMessagesData): React.ReactElement {
  const t = useTranslations('sentMessages');
  const format = useFormatter();
  const [q, setQ] = useQueryState('q', parseAsString.withDefault(''));
  const [channel, setChannel] = useQueryState('channel', parseAsStringEnum(['email', 'whatsapp']));
  const [sender, setSender] = useQueryState('sender', parseAsString);
  const [from, setFrom] = useQueryState('from', parseAsString);
  const [to, setTo] = useQueryState('to', parseAsString);

  const senders = useMemo(() => {
    const byId = new Map<string, string>();
    for (const m of messages)
      if (m.senderId) byId.set(m.senderId, m.senderName ?? t('unknownSender'));
    return [...byId].sort((a, b) => a[1].localeCompare(b[1], 'he'));
  }, [messages, t]);

  const shown = useMemo(
    () =>
      filterSentMessages(messages, {
        q,
        channel,
        sender: scope === 'all' ? sender : null,
        from: dayOrNull(from),
        to: dayOrNull(to),
      }),
    [messages, q, channel, sender, from, to, scope],
  );
  const hasFilter = Boolean(q || channel || sender || from || to);
  const clear = (): void => {
    void setQ(null);
    void setChannel(null);
    void setSender(null);
    void setFrom(null);
    void setTo(null);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-500">{scope === 'all' ? t('scopeAll') : t('scopeOwn')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search
            className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400"
            aria-hidden="true"
          />
          <Input
            value={q}
            onChange={(e) => void setQ(e.target.value || null)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="ps-8"
          />
        </div>
        <select
          aria-label={t('channelLabel')}
          className={FIELD}
          value={channel ?? ''}
          onChange={(e) =>
            void setChannel(
              e.target.value === 'email' || e.target.value === 'whatsapp' ? e.target.value : null,
            )
          }
        >
          <option value="">{t('channelAll')}</option>
          <option value="email">{t('channelEmail')}</option>
          <option value="whatsapp">{t('channelWhatsapp')}</option>
        </select>
        {scope === 'all' && (
          <select
            aria-label={t('senderLabel')}
            className={FIELD}
            value={sender ?? ''}
            onChange={(e) => void setSender(e.target.value || null)}
          >
            <option value="">{t('senderAll')}</option>
            {senders.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-1 text-xs text-neutral-500">
          {t('from')}
          <input
            type="date"
            className={FIELD}
            value={from ?? ''}
            onChange={(e) => void setFrom(e.target.value || null)}
          />
        </label>
        <label className="flex items-center gap-1 text-xs text-neutral-500">
          {t('to')}
          <input
            type="date"
            className={FIELD}
            value={to ?? ''}
            onChange={(e) => void setTo(e.target.value || null)}
          />
        </label>
        {hasFilter && (
          <button
            type="button"
            onClick={clear}
            className="text-brand-gold-text text-sm font-medium hover:underline"
          >
            {t('clear')}
          </button>
        )}
      </div>

      <p className="text-xs text-neutral-500">
        {t('count', { shown: shown.length, total: messages.length })}
      </p>
      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
          {hasFilter ? t('emptyFiltered') : t('empty')}
        </p>
      ) : (
        <ul className="space-y-2">
          {shown.map((m) => (
            <SentMessageRow
              key={m.id}
              message={m}
              showSender={scope === 'all'}
              when={format.dateTime(new Date(m.createdAt), {
                dateStyle: 'short',
                timeStyle: 'short',
                timeZone: 'Asia/Jerusalem',
              })}
            />
          ))}
        </ul>
      )}
      {truncated && <p className="text-xs text-neutral-400">{t('truncated')}</p>}
    </div>
  );
}
