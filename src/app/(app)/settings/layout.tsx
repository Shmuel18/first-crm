import {
  Bell,
  BookUser,
  Building2,
  Calculator,
  FileSignature,
  FileText,
  HardDrive,
  Landmark,
  LayoutGrid,
  ListChecks,
  PhoneCall,
  Plug,
  ScrollText,
  ShieldCheck,
  Tags,
  Trash2,
  Upload,
  UserCog,
  Users,
  Send,
} from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { isCurrentUserOwner, userHasPermission } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

import { SettingsNavLink } from './settings-nav-link';
import { SettingsShell } from './settings-shell';

type SettingsNavItem = {
  href: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  /** Owner-only (is_owner, migs 240/241) — stricter than adminOnly. */
  ownerOnly?: boolean;
  /** Granular permission gate; aligns the nav with the route's own check. */
  permission?: string;
  disabled?: boolean;
  /** Phone only: on desktop the page has its own sidebar entry. */
  mobileOnly?: boolean;
};

type SettingsNavSection = {
  /** Translation key under `settings.nav.sections`; rendered above the items. */
  titleKey: string;
  items: SettingsNavItem[];
};

/**
 * Sections group the 11-item nav into 3 visual chunks so the eye scans by
 * category instead of by line. Section headers don't add clicks and aren't
 * interactive — they're just labels above each group.
 */
const NAV_SECTIONS: SettingsNavSection[] = [
  {
    titleKey: 'personal',
    items: [
      { href: '/settings/profile', labelKey: 'profile', icon: UserCog },
      { href: '/settings/security', labelKey: 'security', icon: ShieldCheck },
      { href: '/settings/notifications', labelKey: 'notifications', icon: Bell },
      { href: '/settings/display', labelKey: 'display', icon: LayoutGrid },
      // Lives in the sidebar on desktop; the phone tab bar has no room for it,
      // so it is reachable from here there.
      { href: '/sent-messages', labelKey: 'sentMessages', icon: Send, mobileOnly: true },
    ],
  },
  {
    titleKey: 'office',
    items: [
      { href: '/settings/office', labelKey: 'office', icon: Building2, adminOnly: true },
      { href: '/settings/people', labelKey: 'people', icon: Users, adminOnly: true },
      { href: '/settings/banks', labelKey: 'banks', icon: Landmark, adminOnly: true },
      { href: '/settings/contact-categories', labelKey: 'contactCategories', icon: Tags, adminOnly: true },
      // The directory is its own screen now (/contacts, in the sidebar); this
      // entry stays as the way in on a phone, whose bottom bar has no room.
      { href: '/contacts', labelKey: 'contacts', icon: BookUser },
    ],
  },
  {
    titleKey: 'system',
    items: [
      { href: '/settings/templates', labelKey: 'templates', icon: FileText, adminOnly: true },
      { href: '/settings/agreement', labelKey: 'agreement', icon: FileSignature, adminOnly: true },
      { href: '/settings/checklists', labelKey: 'checklists', icon: ListChecks, adminOnly: true },
      { href: '/settings/simulators', labelKey: 'simulators', icon: Calculator, permission: 'manage_simulator_settings' },
      { href: '/settings/integrations', labelKey: 'integrations', icon: Plug, adminOnly: true },
      { href: '/settings/desk-phones', labelKey: 'deskPhones', icon: PhoneCall, adminOnly: true },
    ],
  },
  {
    titleKey: 'data',
    items: [
      { href: '/settings/import', labelKey: 'import', icon: Upload, adminOnly: true },
      { href: '/settings/audit-log', labelKey: 'auditLog', icon: ScrollText, adminOnly: true },
      { href: '/settings/recycle-bin', labelKey: 'recycleBin', icon: Trash2, adminOnly: true },
      // Owner-only, not admin-only: a snapshot carries the ma'aser tables, so
      // backup/restore would otherwise be a way around the ledger's gate.
      { href: '/settings/backup', labelKey: 'backup', icon: HardDrive, ownerOnly: true },
    ],
  },
];

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const t = await getTranslations('settings.nav');

  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc('is_admin');
  const canManageSimulators = await userHasPermission('manage_simulator_settings');
  // Only an admin can be the owner, so non-admins never pay for this call.
  const isOwner = isAdmin === true && (await isCurrentUserOwner());

  // Filter items per section, then drop sections that ended up empty (e.g.
  // a non-admin sees no items in the office/data sections — better to hide
  // the headers than to show a header above nothing). Items with a granular
  // `permission` are gated on that permission so the nav matches the route.
  const sections = NAV_SECTIONS.map((section) => ({
    titleKey: section.titleKey,
    items: section.items.filter((it) => {
      if (it.permission === 'manage_simulator_settings') return canManageSimulators;
      if (it.ownerOnly) return isOwner;
      return !it.adminOnly || isAdmin === true;
    }),
  })).filter((section) => section.items.length > 0);

  return (
    <div className="-mt-6">
      <div className="bg-brand-gold-soft text-neutral-900 sticky top-[-1rem] sm:top-[-1.5rem] z-20 shadow-sm -mx-4 px-4 sm:-mx-6 sm:px-6 py-3 border-b border-brand-gold/20">
        <h1 className="font-display text-base font-semibold">{t('pageTitle')}</h1>
        <p className="text-[11px] text-neutral-500 mt-0.5">{t('pageSubtitle')}</p>
      </div>

      <SettingsShell
        nav={
          <nav aria-label={t('sectionsLandmark')} className="space-y-6">
          {sections.map((section) => (
            <div key={section.titleKey} className="space-y-1">
              {/* Plain gold section header — no pill background, just the
                  serif display font in brand-gold-text. Sections are
                  separated by the aside's space-y-6 (parent), so visual
                  grouping comes from spacing, not borders. */}
              <h2 className="font-display text-xs font-medium text-brand-gold-text px-3 pb-1.5">
                {t(`sections.${section.titleKey}`)}
              </h2>
              {section.items.map((item) => {
                const Icon = item.icon;
                if (item.disabled) {
                  return (
                    <div
                      key={item.href}
                      className="flex items-center gap-3 px-3 py-3 md:py-2 rounded-lg text-sm text-neutral-300 cursor-not-allowed pointer-events-none"
                      title={t('comingSoon')}
                      role="link"
                      aria-disabled="true"
                    >
                      <Icon className="size-4" />
                      <span className="flex-1">{t(item.labelKey)}</span>
                      <span className="text-[10px] uppercase text-neutral-400">
                        {t('comingSoon')}
                      </span>
                    </div>
                  );
                }
                const link = (
                  <SettingsNavLink
                    key={item.href}
                    href={item.href}
                    label={t(item.labelKey)}
                    icon={<Icon className="size-4" />}
                  />
                );
                return item.mobileOnly ? (
                  <div key={item.href} className="md:hidden">
                    {link}
                  </div>
                ) : (
                  link
                );
              })}
            </div>
          ))}
          </nav>
        }
      >
        {children}
      </SettingsShell>
    </div>
  );
}
