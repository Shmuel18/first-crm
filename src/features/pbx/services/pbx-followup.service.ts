import { resolveCaseLabels } from '@/features/notifications/services/case-label.service';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatPersonName } from '@/lib/utils/person-name';

import { missedCallTaskTitle, missedCallWho, PBX_TASK_PHONE_KEY } from '../domain/missed-call-task';
import { isExternalPhone, type PbxCallEvent } from '../domain/pbx-call-event';

type Admin = ReturnType<typeof createAdminClient>;
type ClientCase = { caseId: string; advisorId: string | null; name: string };

/**
 * After a call ENDS (webhook, mig 264):
 *  - missed incoming → bell to the client's advisor (known number) and one
 *    open call-back task per number for the office's assignee;
 *  - answered (either direction) → that number counts as reached: its open
 *    missed calls are closed and its call-back task completed.
 * Service role, no user session. Never throws — the raw event is already
 * stored, so a failure here is logged and the call stays visible.
 */
export async function followUpEndedCall(e: PbxCallEvent): Promise<void> {
  if (!e.ended || !e.externalPhone || !isExternalPhone(e.externalPhone)) return;
  try {
    const admin = createAdminClient();
    if (e.status === 'answered') {
      await closeNumber(admin, e.externalPhone, null);
      return;
    }
    if (e.direction === 'outgoing') return;
    const client = await findClientCase(admin, e.externalPhone);
    await Promise.all([notifyAdvisor(admin, e.externalPhone, client), upsertTask(admin, e.externalPhone, client)]);
  } catch (err) {
    console.error('[followUpEndedCall] failed', err instanceof Error ? err.message : 'unknown');
  }
}

/** Close a number's open missed calls + complete its call-back task. */
export async function closeNumber(admin: Admin, phone: string, userId: string | null): Promise<void> {
  const now = new Date().toISOString();
  const results = await Promise.all([
    admin
      .from('pbx_calls')
      .update({ handled_at: now, handled_by: userId })
      .eq('external_phone', phone)
      .eq('ended', true)
      .neq('status', 'answered')
      .is('handled_at', null),
    admin
      .from('tasks')
      .update({ status: 'completed', completed_at: now, completed_by: userId })
      .eq(`metadata->>${PBX_TASK_PHONE_KEY}`, phone)
      .neq('status', 'completed')
      .is('deleted_at', null),
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(`closeNumber failed: ${failed.error.code}`);
}

async function findClientCase(admin: Admin, phone: string): Promise<ClientCase | null> {
  const { data } = await admin
    .from('borrowers')
    .select('first_name, last_name, case_borrowers(cases(id, assigned_advisor_id, is_archived, deleted_at, updated_at))')
    .is('deleted_at', null)
    .or(`phone.eq.${phone},landline_phone.eq.${phone}`)
    .limit(5);
  const candidates = (data ?? []).flatMap((b) =>
    b.case_borrowers.flatMap((cb) =>
      cb.cases && !cb.cases.deleted_at
        ? [{ b, c: cb.cases }]
        : [],
    ),
  );
  // Prefer an open case, then the most recently touched.
  candidates.sort(
    (x, y) =>
      Number(x.c.is_archived) - Number(y.c.is_archived) ||
      (x.c.updated_at < y.c.updated_at ? 1 : -1),
  );
  const top = candidates[0];
  if (!top) return null;
  return {
    caseId: top.c.id,
    advisorId: top.c.assigned_advisor_id,
    name: formatPersonName(top.b.first_name, top.b.last_name),
  };
}

async function notifyAdvisor(admin: Admin, phone: string, client: ClientCase | null): Promise<void> {
  if (!client?.advisorId) return;
  const labels = await resolveCaseLabels(admin, [client.caseId]);
  await admin.from('notifications').insert({
    user_id: client.advisorId,
    type: 'missed_call',
    case_id: client.caseId,
    data: { phone, clientName: client.name || null, caseLabel: labels.get(client.caseId)?.short ?? null },
  });
}

async function upsertTask(admin: Admin, phone: string, client: ClientCase | null): Promise<void> {
  const { data: settings } = await admin
    .from('office_settings')
    .select('missed_call_assignee_id')
    .limit(1)
    .maybeSingle();
  const assignee = settings?.missed_call_assignee_id;
  if (!assignee) return;

  const { count } = await admin
    .from('pbx_calls')
    .select('call_id', { count: 'exact', head: true })
    .eq('external_phone', phone)
    .eq('ended', true)
    .neq('status', 'answered')
    .or('direction.is.null,direction.neq.outgoing')
    .is('handled_at', null);
  const title = missedCallTaskTitle(missedCallWho(phone, client?.name ?? null), Math.max(count ?? 1, 1));

  const { data: open } = await admin
    .from('tasks')
    .select('id')
    .eq(`metadata->>${PBX_TASK_PHONE_KEY}`, phone)
    .neq('status', 'completed')
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle();
  if (open) {
    await admin.from('tasks').update({ title }).eq('id', open.id);
    return;
  }
  await admin.from('tasks').insert({
    title,
    assigned_to: assignee,
    case_id: client?.caseId ?? null,
    is_automated: true,
    due_date: new Date().toISOString(),
    metadata: { [PBX_TASK_PHONE_KEY]: phone },
  });
}
