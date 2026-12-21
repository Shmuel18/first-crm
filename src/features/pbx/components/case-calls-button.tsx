'use client';

import { useState } from 'react';

import { Loader2, Phone } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ACTION_BUTTON_CLASS, ACTION_ICON_CLASS, ACTION_LABEL_CLASS } from '@/components/shared/action-bar-button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tooltip } from '@/components/ui/tooltip';
import { callAction } from '@/lib/actions/call-action';

import { listCaseCallsAction } from '../actions/list-case-calls';
import type { CallRowView } from '../domain/format-call';

import { CallsList } from './calls-list';

type State = { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; rows: CallRowView[] };

/** Action-bar "calls" icon: the client's PBX calls in a dialog, loaded on open. */
export function CaseCallsButton({ caseId }: { caseId: string }) {
  const t = useTranslations('pbx');
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ status: 'idle' });

  async function load(): Promise<void> {
    setState({ status: 'loading' });
    const res = await callAction(() => listCaseCallsAction(caseId));
    setState(res.ok ? { status: 'ready', rows: res.rows } : { status: 'error' });
  }

  return (
    <>
      <Tooltip content={t('callsTitle')}>
        <button
          type="button"
          aria-label={t('callsTitle')}
          className={ACTION_BUTTON_CLASS}
          onClick={() => {
            setOpen(true);
            void load();
          }}
        >
          <Phone className={ACTION_ICON_CLASS} aria-hidden="true" />
          <span className={ACTION_LABEL_CLASS}>{t('callsLabel')}</span>
        </button>
      </Tooltip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('callsTitle')}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[70vh] overflow-y-auto">
            {state.status === 'ready' ? (
              <CallsList rows={state.rows} />
            ) : state.status === 'error' ? (
              <p className="py-8 text-center text-sm text-red-600">{t('loadFailed')}</p>
            ) : (
              <div className="flex justify-center py-8">
                <Loader2 className="size-5 animate-spin text-neutral-400" aria-hidden />
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
