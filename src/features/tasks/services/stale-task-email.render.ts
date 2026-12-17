import type { getTranslations } from 'next-intl/server';

import { escapeHtml, renderBrandedEmail } from '@/lib/email/render';

import type { DigestTask } from '../domain/stale-task-digest';

type T = Awaited<ReturnType<typeof getTranslations<'tasks.staleEmail'>>>;
type Locale = 'he' | 'en';

export type RenderCtx = {
  t: T;
  locale: Locale;
  appUrl: string;
  /** case id → client label ("ישראל ישראלי"), absent for office tasks */
  clients: Map<string, string>;
};

const fmtDate = (iso: string, locale: Locale): string =>
  new Date(iso).toLocaleDateString(locale === 'he' ? 'he-IL' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Asia/Jerusalem',
  });

/** One <ul> of tasks — every piece of user text escaped. */
function taskList(tasks: ReadonlyArray<DigestTask>, ctx: RenderCtx): string {
  const items = tasks.map((task) => {
    const client = task.case_id ? ctx.clients.get(task.case_id) : undefined;
    const when = task.due_date
      ? ctx.t('due', { date: fmtDate(task.due_date, ctx.locale) })
      : ctx.t('lastUpdate', { date: fmtDate(task.updated_at, ctx.locale) });
    const head = client ? `${task.title} · ${client}` : task.title;
    return `<li style="margin:0 0 8px;"><strong>${escapeHtml(head)}</strong><br><span style="color:#767676;font-size:13px;">${escapeHtml(when)}</span></li>`;
  });
  return `<ul style="margin:8px 0 0;padding-inline-start:20px;">${items.join('')}</ul>`;
}

/** Morning email to an employee: their own untouched tasks. */
export function renderAssigneeDigest(
  name: string,
  tasks: ReadonlyArray<DigestTask>,
  ctx: RenderCtx,
): string {
  const intro = `<p style="margin:0 0 4px;">${escapeHtml(ctx.t('greeting', { name }))}</p><p style="margin:0;">${escapeHtml(ctx.t('intro', { count: tasks.length }))}</p>`;
  return renderBrandedEmail({
    locale: ctx.locale,
    heading: ctx.t('heading'),
    bodyHtml: intro + taskList(tasks, ctx),
    cta: { label: ctx.t('cta'), url: `${ctx.appUrl}/tasks` },
    footer: ctx.t('footer'),
  });
}

/** Morning email to whoever assigned the tasks: 48h-untouched, per employee. */
export function renderAssignerDigest(
  name: string,
  perEmployee: ReadonlyArray<{ employee: string; tasks: ReadonlyArray<DigestTask> }>,
  ctx: RenderCtx,
): string {
  const sections = perEmployee
    .map(
      ({ employee, tasks }) =>
        `<p style="margin:16px 0 0;font-weight:700;">${escapeHtml(employee)}</p>${taskList(tasks, ctx)}`,
    )
    .join('');
  const intro = `<p style="margin:0 0 4px;">${escapeHtml(ctx.t('greeting', { name }))}</p><p style="margin:0;">${escapeHtml(ctx.t('managerIntro'))}</p>`;
  return renderBrandedEmail({
    locale: ctx.locale,
    heading: ctx.t('managerHeading'),
    bodyHtml: intro + sections,
    cta: { label: ctx.t('managerCta'), url: `${ctx.appUrl}/tasks?view=assigned-by-me` },
    footer: ctx.t('managerFooter'),
  });
}
