'use client';

import { useTransition } from 'react';

import { FileText, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Tooltip } from '@/components/ui/tooltip';
import { callAction } from '@/lib/actions/call-action';
import { ACTION_BUTTON_CLASS, ACTION_ICON_CLASS, ACTION_LABEL_CLASS } from '@/components/shared/action-bar-button';

import { generateBankPdfAction } from '../actions/generate-bank-pdf';

type Props = {
  caseId: string;
  /** Tooltip text — usually "הפק PDF לבנק". */
  title: string;
  /** One-word caption under the icon. */
  label: string;
};

/**
 * Action-bar icon that asks the server for a freshly rendered bank PDF, then
 * triggers a browser download. base64 → Blob → object URL → anchor click →
 * URL.revokeObjectURL to avoid leaking the blob.
 */
export function GenerateBankPdfButton({ caseId, title, label }: Props) {
  const tc = useTranslations('common');
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    if (isPending) return;
    startTransition(async () => {
      const result = await callAction(() => generateBankPdfAction(caseId));
      if (!result.ok) {
        // Generic translated message — the action never returns a raw error.
        toast.error(tc('saveFailed'));
        return;
      }

      // Decode base64 → Uint8Array → Blob. Atob is fine for binary if we copy
      // byte-by-byte rather than treating the string as utf-8.
      const binary = atob(result.base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  return (
    <Tooltip content={title}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        aria-label={title}
        className={ACTION_BUTTON_CLASS}
      >
        {isPending ? (
          <Loader2 className={`${ACTION_ICON_CLASS} animate-spin`} aria-hidden="true" />
        ) : (
          <FileText className={ACTION_ICON_CLASS} aria-hidden="true" />
        )}
        <span className={ACTION_LABEL_CLASS}>{label}</span>
      </button>
    </Tooltip>
  );
}
