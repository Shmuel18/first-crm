import { getTranslations } from 'next-intl/server';

import { resolveCaseLabels } from '@/features/notifications/services/case-label.service';
import { env, isEmailConfigured } from '@/lib/env';
import { sendEmail } from '@/lib/email/send';
import { checkRateLimit } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { israelWeekday } from '@/lib/utils/israel-time';
import { formatPersonName } from '@/lib/utils/person-name';

import { planStaleTaskEmails, type DigestTask } from '../domain/stale-task-digest';
import {
  renderAssigneeDigest,
  renderAssignerDigest,
  type RenderCtx,
} from './stale-task-email.render';

const TASK_COLUMNS =
  'id, title, status, due_date, updated_at, assigned_to, assigned_by, case_id' as const;
const FRIDAY = 5;
const SATURDAY = 6;

/** `wantsEmail` false = the OWNER switched the digest off in Settings (mig 261;
 *  only the owner may — a non-owner's opt-out is ignored here); the
 *  person is still loaded so their NAME shows in an assigner's digest. */
type Person = { email: string; name: string; locale: 'he' | 'en'; wantsEmail: boolean };
export type StaleTaskEmailResult = {
  skipped?: 'weekend' | 'already_ran' | 'email_off';
  employees: number;
  assigners: number;
  emailed: number;
};

/**
 * Morning email about neglected tasks (Kaufman: the bell goes unread). One
 * email per employee with their tasks untouched 24 business hours, and one per
 * assigner with other people's tasks untouched 48. Sun–Thu only, once a day
 * (DB-backed guard, so a double cron fire never double-sends). `dryRun`
 * returns the counts without sending.
 */
export async function runStaleTaskEmails(dryRun = false): Promise<StaleTaskEmailResult> {
  const none = { employees: 0, assigners: 0, emailed: 0 };
  const now = new Date();
  const weekday = israelWeekday(now);
  if (weekday === FRIDAY || weekday === SATURDAY) return { skipped: 'weekend', ...none };
  if (!dryRun && !isEmailConfigured()) return { skipped: 'email_off', ...none };

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('tasks')
    .select(TASK_COLUMNS)
    .in('status', ['pending', 'in_progress'])
    .is('deleted_at', null);
  if (error) throw new Error(`tasks read failed: ${error.code}`);
  const plan = planStaleTaskEmails<DigestTask>(data ?? [], now);
  const counts = { employees: plan.toAssignees.size, assigners: plan.toAssigners.size };
  if (dryRun) return { ...counts, emailed: 0 };

  const firstRunToday = await checkRateLimit({
    action: 'stale_task_digest',
    subject: 'cron',
    max: 1,
    windowSeconds: 86_400,
  });
  if (!firstRunToday) return { skipped: 'already_ran', ...counts, emailed: 0 };

  const people = await loadPeople(admin, [
    ...plan.toAssignees.keys(),
    ...plan.toAssigners.keys(),
    ...[...plan.toAssigners.values()].flatMap((m) => [...m.keys()]),
  ]);
  const labels = await resolveCaseLabels(
    admin,
    (data ?? []).map((t) => t.case_id),
  );
  const clients = new Map([...labels].map(([id, l]) => [id, l.short]));

  let emailed = 0;
  const send = async (to: Person, subject: string, html: string): Promise<void> => {
    try {
      await sendEmail({ to: to.email, subject, html });
      emailed++;
    } catch (err) {
      console.error('[stale-task-email] send failed', {
        message: err instanceof Error ? err.message : 'unknown',
      });
    }
  };

  for (const [userId, tasks] of plan.toAssignees) {
    const person = people.get(userId);
    if (!person?.wantsEmail) continue;
    const ctx = await ctxFor(person, clients);
    await send(
      person,
      ctx.t('subject'),
      renderAssigneeDigest(person.name || ctx.t('fallbackName'), tasks, ctx),
    );
  }
  for (const [userId, perEmployee] of plan.toAssigners) {
    const person = people.get(userId);
    if (!person?.wantsEmail) continue;
    const ctx = await ctxFor(person, clients);
    const sections = [...perEmployee].map(([employeeId, tasks]) => ({
      employee: people.get(employeeId)?.name || ctx.t('fallbackName'),
      tasks,
    }));
    await send(
      person,
      ctx.t('managerSubject'),
      renderAssignerDigest(person.name || ctx.t('fallbackName'), sections, ctx),
    );
  }
  return { ...counts, emailed };
}

async function ctxFor(person: Person, clients: Map<string, string>): Promise<RenderCtx> {
  const t = await getTranslations({ locale: person.locale, namespace: 'tasks.staleEmail' });
  return { t, locale: person.locale, appUrl: env.NEXT_PUBLIC_APP_URL, clients };
}

/** Active staff with an address, by id. Inactive / address-less people are skipped. */
async function loadPeople(
  admin: ReturnType<typeof createAdminClient>,
  ids: ReadonlyArray<string>,
): Promise<Map<string, Person>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const { data } = await admin
    .from('profiles')
    .select('id, email, first_name, last_name, language, is_active, is_owner')
    .in('id', unique);
  const { data: prefs } = await admin
    .from('notification_preferences')
    .select('user_id, email_stale_tasks')
    .in('user_id', unique);
  const optedOut = new Set(
    (prefs ?? []).filter((r) => r.email_stale_tasks === false).map((r) => r.user_id),
  );
  const people = new Map<string, Person>();
  for (const p of data ?? []) {
    if (!p.email || p.is_active === false) continue;
    const name = formatPersonName(p.first_name, p.last_name);
    const locale = p.language === 'en' ? 'en' : 'he';
    people.set(p.id, {
      email: p.email,
      name,
      locale,
      wantsEmail: !(p.is_owner && optedOut.has(p.id)),
    });
  }
  return people;
}
