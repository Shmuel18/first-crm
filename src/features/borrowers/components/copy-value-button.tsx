'use client';

import { useState } from 'react';

import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Tooltip } from '@/components/ui/tooltip';

/**
 * Copies a contact value (phone / email) to the clipboard. Sits beside the
 * call / mail links: on a phone those open the dialer or the mail app, and
 * the office kept tapping them just to copy the value out.
 */
export function CopyValueButton({ value }: { value: string }) {
  const t = useTranslations('case.borrower');
  const [done, setDone] = useState(false);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      toast.success(t('copied'));
      setTimeout(() => setDone(false), 1500);
    } catch {
      // Clipboard can be refused (permissions / insecure context) — no-op.
    }
  }

  const Icon = done ? Check : Copy;
  return (
    <Tooltip content={t('copy')}>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={t('copy')}
        className="size-7 rounded inline-flex items-center justify-center text-neutral-500 hover:text-brand-gold-text hover:bg-neutral-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold-text/40"
      >
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
