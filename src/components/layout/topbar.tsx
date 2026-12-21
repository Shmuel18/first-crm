import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';

import { ListTodo, Plus } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { UserMenu } from '@/components/layout/user-menu';
import { TOPBAR_ICON_CLASS } from '@/components/layout/topbar-icon-class';
import { Tooltip } from '@/components/ui/tooltip';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { TopbarCallsButton } from '@/features/pbx/components/topbar-calls-button';
import { BRAND } from '@/lib/brand';
import { parseLocale } from '@/lib/i18n/direction';
import { getLayoutBootstrap } from '@/lib/layout/bootstrap';
import { formatPersonName } from '@/lib/utils/person-name';

export async function Topbar() {
  const t = await getTranslations('topbar');
  const locale = parseLocale(await getLocale());

  // Reuses the cached bootstrap envelope from AppLayout — same RPC call,
  // no second round-trip even though both this component and the layout
  // independently call getLayoutBootstrap.
  const { profile, unreadNotifications, recentNotifications, canCreateCase } =
    await getLayoutBootstrap();

  const fullName =
    formatPersonName(profile?.first_name, profile?.last_name) ||
    profile?.email ||
    '';
  const initials = getInitials(profile?.first_name, profile?.last_name, profile?.email);
  const roleName = (locale === 'en' ? profile?.roleNameEn : profile?.roleNameHe) ?? '';

  return (
    <header className="h-16 bg-brand-black text-white sticky top-0 z-30 shadow-md">
      <div className="h-full px-4 flex items-center gap-3">
        {/* Sit the logo in a rail-width (w-16) column flush to the start (right)
            edge — `-ms-4` cancels the header's inline padding — and center it,
            so its center lines up with the icon rail's centered icons below it.
            The logo is sized a touch larger than the rail; the image carries
            transparent side-padding, and `overflow-hidden` clips that padding
            where it spills past the column so the mark stays centered over the
            rail (same position) and never nudges page width. The full-height
            `border-e` continues the icon rail's own end-border up through the
            topbar, so the logo reads as the cap of one continuous right-edge
            spine instead of a mark floating in the corner. */}
        <Link
          href="/cases"
          className="shrink-0 -ms-4 flex h-full w-16 items-center justify-center overflow-hidden border-e border-neutral-900"
          aria-label={BRAND.nameEn}
        >
          <Image
            src={BRAND.logoOnDark}
            alt={BRAND.nameEn}
            width={1536}
            height={1024}
            priority
            className="h-12 w-16 object-contain"
          />
        </Link>

        <div className="flex items-center gap-2 shrink-0 ms-auto">
          {canCreateCase && (
            <Link
              href="/cases/new"
              aria-label={t('newCase')}
              className="btn-gold inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold-light focus-visible:ring-offset-2 focus-visible:ring-offset-brand-black"
            >
              <Plus className="size-4" aria-hidden="true" />
              <span className="hidden md:inline">{t('newCase')}</span>
            </Link>
          )}

          {/* "לטיפול" moved here from the dashboard tabs (Kaufman, 2026-12-21). */}
          <Tooltip content={t('attention')}>
            <Link href="/cases?view=attention" aria-label={t('attention')} className={TOPBAR_ICON_CLASS}>
              <ListTodo className="size-4" aria-hidden="true" />
            </Link>
          </Tooltip>

          <Suspense fallback={null}>
            <TopbarCallsButton />
          </Suspense>

          <NotificationBell
            initialUnread={unreadNotifications}
            notifications={recentNotifications}
            locale={locale}
          />

          <UserMenu fullName={fullName} initials={initials} roleName={roleName} />
        </div>
      </div>
    </header>
  );
}

function getInitials(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  email: string | null | undefined,
): string {
  const first = firstName?.[0] ?? '';
  const last = lastName?.[0] ?? '';
  const combined = (first + last).trim();
  if (combined) return combined;
  return email?.[0]?.toUpperCase() ?? '?';
}
