'use client';

import { useState, useTransition } from 'react';

import { PhoneCall } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { callAction } from '@/lib/actions/call-action';
import { formatPersonName } from '@/lib/utils/person-name';

import { removeDialLinkAction } from '../actions/remove-dial-link';
import { DialLinkDialog } from './dial-link-dialog';

type Person = { id: string; first_name: string | null; last_name: string | null };
type Props = {
  people: ReadonlyArray<Person>;
  extensions: Readonly<Record<string, string>>;
  defaultOpen?: boolean;
};

/** Managers (settings) and the owner (calls screen): who dials from which desk phone. */
export function DialLinksSettings({ people, extensions, defaultOpen = false }: Props) {
  const t = useTranslations('pbx');
  const [editing, setEditing] = useState<{ id: string; name: string; extension: string | null } | null>(null);
  const [pending, startTransition] = useTransition();

  const remove = (id: string): void =>
    startTransition(async () => {
      const res = await callAction(() => removeDialLinkAction(id));
      if (res.ok) toast.success(t('dialLinkRemoved'));
      else toast.error(t('dialLinkFailed'));
    });

  return (
    <details open={defaultOpen} className="group rounded-xl border border-neutral-200 bg-white px-4 py-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-neutral-800">
        <PhoneCall className="size-4 text-brand-gold-text" aria-hidden="true" />
        {t('dialLinksTitle')}
        <span className="ms-auto text-xs font-normal text-neutral-500">
          {t('dialLinksCount', { count: Object.keys(extensions).length })}
        </span>
      </summary>
      <p className="mt-2 text-xs text-neutral-500">{t('dialLinksHelp')}</p>
      <ul className="mt-2 divide-y divide-neutral-100">
        {people.map((p) => {
          const name = formatPersonName(p.first_name, p.last_name);
          const ext = extensions[p.id] ?? null;
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
              <span className="min-w-0 flex-1 text-neutral-800">{name}</span>
              <span className={ext ? 'text-emerald-700' : 'text-neutral-400'}>
                {ext ? t('dialLinkSet', { extension: ext }) : t('dialLinkNotSet')}
              </span>
              <button
                type="button"
                onClick={() => setEditing({ id: p.id, name, extension: ext })}
                className="rounded-md px-2 py-1 text-xs text-brand-gold-text hover:bg-brand-gold-soft"
              >
                {ext ? t('dialLinkReplace') : t('dialLinkAdd')}
              </button>
              {ext && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => remove(p.id)}
                  className="rounded-md px-2 py-1 text-xs text-neutral-500 hover:bg-red-50 hover:text-red-600"
                >
                  {t('dialLinkRemove')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <DialLinkDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} person={editing} />
    </details>
  );
}
