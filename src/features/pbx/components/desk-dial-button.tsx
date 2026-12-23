'use client';

import { useTransition } from 'react';

import { Loader2, PhoneCall } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Tooltip } from '@/components/ui/tooltip';
import { callAction } from '@/lib/actions/call-action';

import { dialFromDeskPhoneAction } from '../actions/dial-from-desk-phone';
import { useHasDeskPhone } from './desk-phone-provider';

type Props = {
  phone: string | null | undefined;
  /** icon = a 28px icon button beside a field; chip = a labelled pill button. */
  variant?: 'icon' | 'chip';
  className?: string;
};

const ERROR_KEY = {
  unauthorized: 'deskDialFailed',
  invalid_phone: 'deskDialInvalidPhone',
  not_configured: 'deskDialNotConfigured',
  rate_limited: 'deskDialRateLimited',
  pbx_failed: 'deskDialFailed',
} as const;

/**
 * "Dial from my desk phone": the server asks ClickCall to make the user's
 * desk phone call this number, answering on speaker. Renders nothing for a
 * user without a desk phone set up on the calls screen.
 */
export function DeskDialButton({ phone, variant = 'icon', className = '' }: Props) {
  const t = useTranslations('pbx');
  const enabled = useHasDeskPhone();
  const [pending, startTransition] = useTransition();
  if (!enabled || !phone) return null;

  const dial = (): void =>
    startTransition(async () => {
      const res = await callAction(() => dialFromDeskPhoneAction(phone));
      if (res.ok) toast.success(t('deskDialing'));
      else toast.error(t(res.error === 'network' ? 'deskDialFailed' : ERROR_KEY[res.error]));
    });

  const Icon = pending ? Loader2 : PhoneCall;
  const iconClass = `size-3.5 ${pending ? 'animate-spin' : ''}`;
  if (variant === 'chip') {
    return (
      <button
        type="button"
        onClick={dial}
        disabled={pending}
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border border-brand-gold-dark/50 bg-brand-gold-soft px-3 text-xs text-brand-gold-text transition hover:border-brand-gold-text disabled:opacity-60 ${className}`}
      >
        <Icon className={iconClass} aria-hidden="true" />
        {t('deskDial')}
      </button>
    );
  }
  return (
    <Tooltip content={t('deskDial')}>
      <button
        type="button"
        onClick={dial}
        disabled={pending}
        aria-label={t('deskDial')}
        className={`inline-flex size-7 items-center justify-center rounded text-brand-gold-text transition hover:bg-brand-gold-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold-text/40 disabled:opacity-60 ${className}`}
      >
        <Icon className={iconClass} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
