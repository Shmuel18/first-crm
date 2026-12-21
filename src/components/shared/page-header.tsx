import type { ReactNode } from 'react';

type PageHeaderProps = {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  rightSlot?: ReactNode;
};

/**
 * Full-bleed premium page banner (gold icon chip + display-font title) used by
 * top-level app pages. Cancels the layout's padding (p-4 on phones, p-6 from sm) so it spans edge to
 * edge under the topbar, mirroring the dashboard welcome banner.
 */
export function PageHeader({ icon, title, subtitle, rightSlot }: PageHeaderProps) {
  return (
    <div className="-mx-4 -mt-4 sm:-mx-6 sm:-mt-6 bg-gradient-to-l from-brand-surface via-white to-brand-surface px-4 sm:px-6 py-5 border-b border-neutral-200">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="size-11 rounded-xl bg-brand-gold-tint text-brand-gold-text border border-brand-gold-hover flex items-center justify-center [&_svg]:size-5">
            {icon}
          </span>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-neutral-900 leading-tight">
              {title}
            </h1>
            {subtitle && <p className="text-sm text-neutral-500 mt-0.5">{subtitle}</p>}
          </div>
        </div>
        {rightSlot && <div className="flex items-center gap-2">{rightSlot}</div>}
      </div>
    </div>
  );
}
