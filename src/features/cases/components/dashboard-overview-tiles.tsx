'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { useTranslations } from 'next-intl';

export type StageTile = { id: string; label: string; count: number; color: string | null };
export type EmployeeTile = { id: string; name: string; count: number; href: string };

type Props = { stages: ReadonlyArray<StageTile>; employees: ReadonlyArray<EmployeeTile> };

/**
 * Dashboard overview (Kaufman, 2026-12): one tile per stage (active cases in
 * it — click filters the table to that stage) and one tile per employee with
 * their open-task count (click opens their tasks). A regular employee gets
 * only their own tile. Rendering only; counts come from the page.
 */
export function DashboardOverviewTiles({ stages, employees }: Props) {
  const t = useTranslations('dashboard.overview');
  const sp = useSearchParams();
  const activeStage = sp.get('view') === 'active' ? sp.get('stage') : null;

  return (
    <div className="space-y-3 px-4 pt-3 sm:px-6">
      <TileRow label={t('stages')}>
        {stages.map((s) => (
          <Tile
            key={s.id}
            href={activeStage === s.id ? '/cases?view=active' : `/cases?view=active&stage=${s.id}`}
            count={s.count}
            label={s.label}
            color={s.color}
            active={activeStage === s.id}
          />
        ))}
      </TileRow>
      {employees.length > 0 && (
        <TileRow label={t('employeeTasks')}>
          {employees.map((e) => (
            <Tile key={e.id} href={e.href} count={e.count} label={e.name} />
          ))}
        </TileRow>
      )}
    </div>
  );
}

function TileRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 flex items-center gap-2 text-xs font-bold text-neutral-700">
        <span aria-hidden="true" className="h-3.5 w-1 rounded-full bg-brand-gold" />
        {label}
      </h2>
      {/* Scrolls sideways on a phone; wraps into a grid on wider screens. */}
      <div className="flex gap-2 overflow-x-auto pb-1 md:grid md:grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] md:overflow-visible">
        {children}
      </div>
    </section>
  );
}

type TileProps = { href: string; count: number; label: string; color?: string | null; active?: boolean };

/**
 * A stage tile is tinted in its stage's colour, the same recipe as
 * CaseStatusBadge: faint tint background + a solid edge in the hue, with the
 * text kept dark neutral (the raw hue as text fails WCAG AA for pale stages).
 * The selected stage gets a full ring in its colour.
 */
function Tile({ href, count, label, color, active = false }: TileProps) {
  const style = color
    ? {
        backgroundColor: `${color}25`,
        borderColor: color,
        boxShadow: active ? `0 0 0 2px ${color}` : undefined,
      }
    : undefined;
  return (
    <Link
      href={href}
      aria-current={active ? 'true' : undefined}
      style={style}
      className={[
        'min-w-[6.5rem] shrink-0 rounded-xl border px-2 py-2 text-center transition hover:brightness-95',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold-text/50',
        color ? 'border-t-4' : 'border-neutral-200 bg-white hover:border-brand-gold-dark',
        active && !color ? 'border-brand-black ring-2 ring-brand-black' : '',
      ].join(' ')}
    >
      <span className="block text-xl font-bold tabular-nums text-neutral-900">{count}</span>
      <span className={`block truncate text-xs ${active ? 'font-semibold text-neutral-900' : 'text-neutral-600'}`}>
        {label}
      </span>
    </Link>
  );
}
