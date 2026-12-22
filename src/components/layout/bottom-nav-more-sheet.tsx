'use client';

import { useState } from 'react';

import Link from 'next/link';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import type { BottomNavItem } from './bottom-nav-items';
import { isNavItemActive } from './is-nav-item-active';

type Props = { items: readonly BottomNavItem[]; pathname: string; tabClass: string };

/** The bar's fifth slot: a bottom sheet with every other screen the user may open. */
export function BottomNavMoreSheet({ items, pathname, tabClass }: Props): React.ReactElement {
  const t = useTranslations('nav');
  const [open, setOpen] = useState(false);
  const active = items.some((i) => isNavItemActive(pathname, i.href));

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger
        aria-label={t('more')}
        className={cn(tabClass, active ? 'text-brand-gold-light' : 'text-neutral-300 hover:text-white')}
      >
        {active && <span aria-hidden="true" className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-brand-gold" />}
        <Menu className="size-5" aria-hidden="true" />
        <span className="max-w-full truncate">{t('more')}</span>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/50 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <DialogPrimitive.Popup className="fixed inset-x-0 bottom-0 z-50 rounded-t-3xl bg-white px-4 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl transition-transform duration-200 data-[ending-style]:translate-y-full data-[starting-style]:translate-y-full">
          <div aria-hidden="true" className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-neutral-300" />
          <DialogPrimitive.Title className="mb-3 text-base font-semibold text-neutral-900">{t('allScreens')}</DialogPrimitive.Title>
          <ul className="grid grid-cols-3 gap-2.5">
            {items.map((item) => {
              const Icon = item.icon;
              const current = isNavItemActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      'flex h-full flex-col items-center gap-2 rounded-2xl border px-1 py-3.5 text-center text-[13px] text-neutral-800 transition',
                      current ? 'border-brand-gold bg-brand-gold-soft' : 'border-neutral-200 active:bg-neutral-50',
                    )}
                  >
                    <Icon className="size-6 text-brand-gold-text" aria-hidden="true" />
                    {t(item.key)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
