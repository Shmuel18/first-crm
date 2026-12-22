'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useTranslations } from 'next-intl';

import { useTaskBadge } from '@/features/tasks/components/task-badge-provider';

import { pickBottomNavItems, type BottomNavItem } from './bottom-nav-items';
import { BottomNavMoreSheet } from './bottom-nav-more-sheet';
import { isNavItemActive } from './is-nav-item-active';

type Props = {
  isManager?: boolean;
  canViewCollections?: boolean;
  canUseTimeClock?: boolean;
  canViewInbox?: boolean;
  canViewMaaser?: boolean;
};

/**
 * Fixed bottom tab bar for phones (`md:hidden`); the desktop icon rail takes
 * over at md+. Four fixed tabs picked per user (Kaufman, 2026-12-22: cases,
 * tasks, time clock, calls — gaps filled by calendar, contacts) and a fifth
 * "more" slot that opens every other screen the user may reach, so a new
 * screen never has to hide inside Settings again.
 */
export function BottomNav({
  isManager,
  canViewCollections,
  canUseTimeClock,
  canViewInbox,
  canViewMaaser,
}: Props): React.ReactElement {
  const pathname = usePathname();
  const t = useTranslations('nav');
  // Live counts (TaskBadgeProvider) — see the note in the desktop Sidebar.
  const { pending: tasksBadge, critical: criticalTasksBadge } = useTaskBadge();
  const { tabs, more } = pickBottomNavItems({
    isManager: isManager === true,
    isOwner: canViewMaaser === true,
    canViewCollections: canViewCollections === true,
    canUseTimeClock: canUseTimeClock === true,
    canViewInbox: canViewInbox === true,
  });

  return (
    <nav
      aria-label={t('primary')}
      className="md:hidden fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t border-neutral-900 bg-brand-black pb-[env(safe-area-inset-bottom)] text-white"
    >
      {tabs.map((item) => (
        <TabLink
          key={item.href}
          item={item.key === 'tasks' ? { ...item, badge: tasksBadge, criticalBadge: criticalTasksBadge } : item}
          pathname={pathname}
          t={t}
        />
      ))}
      <BottomNavMoreSheet items={more} pathname={pathname} tabClass={TAB_CLASS} />
    </nav>
  );
}

type NavItem = BottomNavItem & { badge?: number; criticalBadge?: number };

const TAB_CLASS = [
  'relative min-w-0 flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] transition-colors',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-gold',
].join(' ');

type TFn = ReturnType<typeof useTranslations<'nav'>>;

function TabLink({ item, pathname, t }: { item: NavItem; pathname: string; t: TFn }): React.ReactElement {
  const Icon = item.icon;
  const active = isNavItemActive(pathname, item.href);
  const badge = item.badge && item.badge > 0 ? item.badge : undefined;
  const critical = item.criticalBadge && item.criticalBadge > 0 ? item.criticalBadge : undefined;
  const label = t(item.key);
  const accessibleName = badge ? `${label} — ${t('unreadTasks', { count: badge })}` : label;

  return (
    <Link
      href={item.href}
      aria-label={accessibleName}
      aria-current={active ? 'page' : undefined}
      className={`${TAB_CLASS} ${active ? 'text-brand-gold-light' : 'text-neutral-300 hover:text-white'}`}
    >
      {active && (
        <span aria-hidden="true" className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-brand-gold" />
      )}
      <span className="relative">
        <Icon className="size-5" aria-hidden="true" />
        {badge !== undefined && (
          <span
            aria-hidden="true"
            className={[
              'absolute -top-1.5 -end-2 min-w-4 h-4 px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center',
              critical ? 'task-critical-dot bg-red-600 text-white' : 'bg-brand-gold text-brand-black',
            ].join(' ')}
          >
            {critical ?? badge}
          </span>
        )}
      </span>
      <span className="max-w-full truncate">{label}</span>
    </Link>
  );
}
