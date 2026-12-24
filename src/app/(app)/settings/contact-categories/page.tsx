import { redirect } from 'next/navigation';

import { getTranslations } from 'next-intl/server';

import { ContactCategoriesManager } from '@/features/contacts/components/settings/contact-categories-manager';
import { listEditableCategories } from '@/features/contacts/services/contact-categories.service';
import { listProfessionalContacts } from '@/features/contacts/services/contacts.service';
import { isCurrentUserAdmin } from '@/lib/auth/permissions';

/** Settings → Contact categories (admin): add the office's own, rename any. */
export default async function ContactCategoriesSettingsPage() {
  if (!(await isCurrentUserAdmin())) redirect('/settings/profile');

  const [categories, contacts, t] = await Promise.all([
    listEditableCategories(),
    listProfessionalContacts(),
    getTranslations('settings.contactCategories'),
  ]);
  const counts: Record<string, number> = {};
  for (const c of contacts) counts[c.kind] = (counts[c.kind] ?? 0) + 1;

  return (
    <div className="max-w-2xl">
      <header className="mb-6">
        <h2 className="font-display text-xl font-semibold text-neutral-900">{t('title')}</h2>
        <p className="mt-0.5 text-sm text-neutral-500">{t('subtitle')}</p>
      </header>
      <ContactCategoriesManager categories={categories} counts={counts} />
    </div>
  );
}
