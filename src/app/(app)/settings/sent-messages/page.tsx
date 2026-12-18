import { getTranslations } from 'next-intl/server';

import { SentMessagesView } from '@/features/sent-messages/components/sent-messages-view';
import { listSentMessages } from '@/features/sent-messages/services/sent-messages.service';

/**
 * "הודעות יוצאות" — every email / WhatsApp sent to clients from the system.
 * The owner sees the whole office; everyone else only their own (the service
 * enforces the scope server-side).
 */
export default async function SentMessagesSettingsPage(): Promise<React.ReactElement> {
  const [data, t] = await Promise.all([listSentMessages(), getTranslations('sentMessages')]);

  return (
    <div className="max-w-3xl">
      <header className="mb-6">
        <h2 className="font-display text-xl font-semibold text-neutral-900">{t('title')}</h2>
        <p className="mt-0.5 text-sm text-neutral-500">{t('subtitle')}</p>
      </header>
      <SentMessagesView {...data} />
    </div>
  );
}
