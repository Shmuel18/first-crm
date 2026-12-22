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

export type BottomNavKey =
  | 'cases'
  | 'tasks'
  | 'timeClock'
  | 'calls'
  | 'calendar'
  | 'contacts'
  | 'simulators'
  | 'sentMessages'
  | 'inbox'
  | 'statistics'
  | 'collections'
  | 'maaser'
  | 'settings';

export type BottomNavItem = {
  key: BottomNavKey;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
};

export type BottomNavAccess = {
  isManager: boolean;
  isOwner: boolean;
  canViewCollections: boolean;
  canUseTimeClock: boolean;
  canViewInbox: boolean;
};

/** Every phone destination, in the order the "more" sheet lists them. */
const ALL_ITEMS: readonly BottomNavItem[] = [
  { key: 'cases', href: '/cases', icon: LayoutDashboard },
  { key: 'tasks', href: '/tasks', icon: CheckSquare },
  { key: 'timeClock', href: '/time-clock', icon: Clock },
  { key: 'calls', href: '/calls', icon: Phone },
  { key: 'calendar', href: '/calendar', icon: CalendarDays },
  { key: 'contacts', href: '/contacts', icon: BookUser },
  { key: 'simulators', href: '/simulators', icon: Calculator },
  { key: 'sentMessages', href: '/sent-messages', icon: Send },
  { key: 'inbox', href: '/inbox', icon: Inbox },
  { key: 'statistics', href: '/statistics', icon: BarChart3 },
  { key: 'collections', href: '/collections', icon: Coins },
  { key: 'maaser', href: '/maaser', icon: HandCoins },
  { key: 'settings', href: '/settings', icon: Settings },
];

/**
 * Kaufman's bar (2026-12-22): cases, tasks, time clock, calls — each only for
 * who may open it, the gaps filled by calendar then contacts.
 */
const TAB_PRIORITY: readonly BottomNavKey[] = ['cases', 'tasks', 'timeClock', 'calls', 'calendar', 'contacts'];
const TAB_COUNT = 4;

function isAllowed(key: BottomNavKey, a: BottomNavAccess): boolean {
  switch (key) {
    case 'timeClock':
      return a.canUseTimeClock;
    case 'calls':
    case 'maaser':
      return a.isOwner;
    case 'inbox':
      return a.canViewInbox;
    case 'statistics':
      return a.isManager;
    case 'collections':
      return a.canViewCollections;
    default:
      return true;
  }
}

/** The four fixed tabs, and everything else the user may open for the "more" sheet. */
export function pickBottomNavItems(a: BottomNavAccess): { tabs: BottomNavItem[]; more: BottomNavItem[] } {
  const allowed = ALL_ITEMS.filter((item) => isAllowed(item.key, a));
  const tabKeys = TAB_PRIORITY.filter((k) => isAllowed(k, a)).slice(0, TAB_COUNT);
  const tabs = tabKeys.flatMap((k) => allowed.filter((i) => i.key === k));
  return { tabs, more: allowed.filter((i) => !tabKeys.includes(i.key)) };
}
