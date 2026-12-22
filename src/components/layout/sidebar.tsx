'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import {
  BarChart3,
  BookUser,
  Calculator,
  CalendarDays,
  CheckSquare,
  Clock,
  Coins,
  HandCoins,
  Inbox,
  LayoutDashboard,
  Phone,
  Send,
  Settings,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useTaskBadge } from '@/features/tasks/components/task-badge-provider';

import { isNavItemActive } from './is-nav-item-active';

type NavItem = {
  href: string;
  labelKey: 'cases' | 'tasks' | 'calendar' | 'contacts' | 'sentMessages' | 'calls' | 'inbox' | 'simulators' | 'statistics' | 'maaser' | 'collections' | 'timeClock' | 'settings';
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  criticalBadge?: number;
  adminOnly?: boolean;
  /** Gated on being a manager OR a tracked hourly employee (the time clock). */
  timeClockOnly?: boolean;
  /** Gated on the view_collections permission (not the admin flag) so the
   *  manager can delegate גבייה to a non-admin "collections officer". */
  collectionsOnly?: boolean;
  /** Gated on view_ai_inbox — the smart mail-triage queue (mig 234). */
  inboxOnly?: boolean;
  /** Gated on is_owner (migs 240/241), NOT the admin flag: the office has a
   *  second manager who gets everything except the owner's tithe ledger. */
  maaserOnly?: boolean;
};

// Team / Templates / Audit Log used to live here as top-level admin items.
// They moved into Settings (tabs) so the sidebar stays minimal and identical
// for admins and advisors. Pages still live at /team, /templates, /audit-log
// as redirects to /settings/<name> for back-compat with any old bookmarks.
const BASE_TOP_ITEMS: readonly NavItem[] = [
  { href: '/cases', labelKey: 'cases', icon: LayoutDashboard },
  { href: '/tasks', labelKey: 'tasks', icon: CheckSquare },
  { href: '/calendar', labelKey: 'calendar', icon: CalendarDays },
  { href: '/contacts', labelKey: 'contacts', icon: BookUser },
  { href: '/sent-messages', labelKey: 'sentMessages', icon: Send },
  // Owner-only, like the tithe ledger (same is_owner gate).
  { href: '/calls', labelKey: 'calls', icon: Phone, maaserOnly: true },
  { href: '/inbox', labelKey: 'inbox', icon: Inbox, inboxOnly: true },
  { href: '/simulators', labelKey: 'simulators', icon: Calculator },
  { href: '/statistics', labelKey: 'statistics', icon: BarChart3, adminOnly: true },
  { href: '/collections', labelKey: 'collections', icon: Coins, collectionsOnly: true },
  { href: '/maaser', labelKey: 'maaser', icon: HandCoins, maaserOnly: true },
  { href: '/time-clock', labelKey: 'timeClock', icon: Clock, timeClockOnly: true },
] as const;

const BOTTOM_ITEMS: readonly NavItem[] = [
  { href: '/settings', labelKey: 'settings', icon: Settings },
] as const;

type SidebarProps = {
  isManager?: boolean;
  canViewCollections?: boolean;
  canUseTimeClock?: boolean;
  canViewInbox?: boolean;
  canViewMaaser?: boolean;
};

export function Sidebar({
  isManager,
  canViewCollections,
  canUseTimeClock,
  canViewInbox,
  canViewMaaser,
}: SidebarProps) {
  const pathname = usePathname();
  const t = useTranslations('nav');
  // Live counts (TaskBadgeProvider), NOT props: this rail lives in the layout,
  // which a soft navigation never re-renders — props would freeze at whatever
  // the count was on the last full page load.
  const { pending: tasksBadge, critical: criticalTasksBadge } = useTaskBadge();

  const topItems = BASE_TOP_ITEMS.filter(
    (item) =>
      (!item.adminOnly || isManager) &&
      (!item.collectionsOnly || canViewCollections) &&
      (!item.timeClockOnly || canUseTimeClock) &&
      (!item.inboxOnly || canViewInbox) &&
      (!item.maaserOnly || canViewMaaser),
  ).map((item) =>
    item.labelKey === 'tasks'
      ? { ...item, badge: tasksBadge, criticalBadge: criticalTasksBadge }
      : item,
  );

  return (
    <aside
      aria-label={t('sidebar')}
      // z-30 (same as the topbar — they sit on different rows so they never
      // overlap visually) so the icon-hover tooltips render above the sticky
      // case / documents action bars in the main scroll area (which use z-20).
      className="hidden md:flex flex-col w-16 bg-brand-black fixed start-0 top-16 bottom-0 z-30 border-e border-neutral-900 py-3"
    >
      <nav aria-label={t('primary')} className="flex-1 flex flex-col gap-1 px-2">
        {topItems.map((item) => (
          <SidebarLink key={item.href} item={item} pathname={pathname} label={t(item.labelKey)} />
        ))}
      </nav>

      <div className="flex flex-col gap-1 px-2 pt-3 border-t border-neutral-900">
        {BOTTOM_ITEMS.map((item) => (
          <SidebarLink key={item.href} item={item} pathname={pathname} label={t(item.labelKey)} />
        ))}
      </div>
    </aside>
  );
}

function SidebarLink({
  item,
  pathname,
  label,
}: {
  item: NavItem;
  pathname: string;
  label: string;
}) {
  const t = useTranslations('nav');
  const Icon = item.icon;
  const isActive = isNavItemActive(pathname, item.href);
  const badge = item.badge && item.badge > 0 ? item.badge : undefined;
  const criticalBadge =
    item.criticalBadge && item.criticalBadge > 0 ? item.criticalBadge : undefined;
  const accessibleName = badge ? `${label} — ${t('unreadTasks', { count: badge })}` : label;

  return (
    <Link
      href={item.href}
      aria-label={accessibleName}
      aria-current={isActive ? 'page' : undefined}
      className={[
        'group relative h-12 rounded-lg flex items-center justify-center transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 focus-visible:ring-offset-brand-black',
        isActive
          ? 'bg-brand-gold/25 text-brand-gold-light'
          : 'text-neutral-300 hover:text-neutral-100 hover:bg-neutral-900',
      ].join(' ')}
    >
      {/* Logical start-edge accent bar — clearly marks the active item on the
          dark rail (RTL-safe via start-0). */}
      {isActive && (
        <span
          aria-hidden="true"
          className="absolute start-0 top-2 bottom-2 w-1 rounded-full bg-brand-gold"
        />
      )}

      <Icon className="size-5" aria-hidden="true" />

      {badge !== undefined && (
        <span
          aria-hidden="true"
          className={[
            'absolute top-1.5 end-1.5 min-w-4 h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center',
            criticalBadge
              ? 'task-critical-dot bg-red-600 text-white'
              : 'bg-brand-gold text-brand-black',
          ].join(' ')}
        >
          {criticalBadge ?? badge}
        </span>
      )}

      <span
        aria-hidden="true"
        className="absolute start-full ms-2 px-2 py-1 bg-brand-black border border-brand-gold/40 text-white text-xs rounded whitespace-nowrap opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-visible:opacity-100 group-focus-visible:visible transition pointer-events-none z-50"
      >
        {label}
      </span>
    </Link>
  );
}
