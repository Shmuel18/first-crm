import { getTranslations } from 'next-intl/server';

import { SentMessagesView } from '@/features/sent-messages/components/sent-messages-view';
import { listSentMessages } from '@/features/sent-messages/services/sent-messages.service';

export async function generateMetadata(): Promise<{ title: string }> {
  const t = await getTranslations('sentMessages');
  return { title: t('title') };
}

/**
 * "הודעות יוצאות" — every email / WhatsApp sent to clients from the system.
 * The owner sees the whole office; everyone else only their own (the service
 * enforces the scope server-side). A top-level page reached from the sidebar
 * (was under Settings until 2026-12).
 */
export default async function SentMessagesPage(): Promise<React.ReactElement> {
  const [data, t] = await Promise.all([listSentMessages(), getTranslations('sentMessages')]);

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-neutral-900">{t('title')}</h1>
        <p className="mt-0.5 text-sm text-neutral-500">{t('subtitle')}</p>
      </header>
      <SentMessagesView {...data} />
    </div>
  );
}
