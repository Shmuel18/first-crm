import { redirect } from 'next/navigation';

import { getTranslations } from 'next-intl/server';

import { DialLinksSettings } from '@/features/pbx/components/dial-links-settings';
import { listDialLinkStatus } from '@/features/pbx/services/dial-links.service';
import { listAssignableProfiles } from '@/features/tasks/services/tasks.service';
import { isCurrentUserAdmin } from '@/lib/auth/permissions';

/** Managers set which employee dials from which desk phone (mig 267). */
export default async function DeskPhonesSettingsPage() {
  if (!(await isCurrentUserAdmin())) redirect('/settings/profile');

  const [t, people, links] = await Promise.all([
    getTranslations('settings.nav'),
    listAssignableProfiles(),
    listDialLinkStatus(),
  ]);

  return (
    <div className="max-w-2xl">
      <header className="mb-6">
        <h2 className="font-display text-xl font-semibold text-neutral-900">{t('deskPhones')}</h2>
      </header>
      <DialLinksSettings
        people={people}
        extensions={Object.fromEntries(links.map((l) => [l.userId, l.extension]))}
        defaultOpen
      />
    </div>
  );
}
