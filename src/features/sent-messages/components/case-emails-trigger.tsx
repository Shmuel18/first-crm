'use client';

import { useState } from 'react';

import { Loader2, Mail, Plus } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { ACTION_BUTTON_CLASS, ACTION_ICON_CLASS, ACTION_LABEL_CLASS } from '@/components/shared/action-bar-button';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tooltip } from '@/components/ui/tooltip';
import { callAction } from '@/lib/actions/call-action';

import { listCaseSentMessagesAction } from '../actions/list-case-sent-messages';
import type { SentMessagesData } from '../types';

import { SentMessageRow } from './sent-message-row';

type Props = {
  caseId: string;
  title: string;
  label: string;
  hasEmail: boolean;
  /** Opens the parent's compose dialog (recipients, attachments, send). */
  onNewEmail: () => void;
};

type State = { status: 'loading' | 'error' } | { status: 'ready'; data: SentMessagesData };

/**
 * Case action bar "emails" icon (Kaufman, 2026-12-21): write a new email to the
 * client, and see what was already sent in this case, in one place.
 */
export function CaseEmailsTrigger({ caseId, title, label, hasEmail, onNewEmail }: Props) {
  const t = useTranslations('sentMessages');
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ status: 'loading' });

  async function load(): Promise<void> {
    setState({ status: 'loading' });
    const res = await callAction(() => listCaseSentMessagesAction(caseId));
    setState(res.ok ? { status: 'ready', data: res.data } : { status: 'error' });
  }

  return (
    <>
      <Tooltip content={title}>
        <button
          type="button"
          aria-label={title}
          className={ACTION_BUTTON_CLASS}
          onClick={() => {
            setOpen(true);
            void load();
          }}
        >
          <Mail className={ACTION_ICON_CLASS} aria-hidden="true" />
          <span className={ACTION_LABEL_CLASS}>{label}</span>
        </button>
      </Tooltip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <Button
            type="button"
            className="w-fit justify-self-start"
            disabled={!hasEmail}
            onClick={() => {
              setOpen(false);
              onNewEmail();
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            {hasEmail ? t('caseNewEmail') : t('caseNoEmail')}
          </Button>
          <h3 className="text-sm font-semibold text-neutral-800">{t('caseSentTitle')}</h3>
          <div className="max-h-[55vh] overflow-y-auto">
            {state.status === 'ready' ? (
              state.data.messages.length === 0 ? (
                <p className="py-6 text-center text-sm text-neutral-500">{t('caseNoneSent')}</p>
              ) : (
                <ul className="space-y-2">
                  {state.data.messages.map((m) => (
                    <SentMessageRow
                      key={m.id}
                      message={m}
                      showSender={state.data.scope === 'all'}
                      when={format.dateTime(new Date(m.createdAt), {
                        dateStyle: 'short',
                        timeStyle: 'short',
                        timeZone: 'Asia/Jerusalem',
                      })}
                    />
                  ))}
                </ul>
              )
            ) : state.status === 'error' ? (
              <p className="py-6 text-center text-sm text-red-600">{t('caseLoadFailed')}</p>
            ) : (
              <div className="flex justify-center py-6">
                <Loader2 className="size-5 animate-spin text-neutral-400" aria-hidden />
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
