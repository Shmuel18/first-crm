import { createAdminClient } from '@/lib/supabase/admin';

import {
  attentionReasonsFor,
  untouchedCutoff,
  type AttentionReason,
  type AttentionSignals,
} from '../domain/case-attention';
import { isTargetDateExemptStatusKey } from '../domain/case-state';
import type { CaseWithRelations } from '../types';

type CaseIdRow = { case_id: string | null };

function idSet(rows: ReadonlyArray<CaseIdRow> | null): Set<string> {
  return new Set((rows ?? []).map((r) => r.case_id).filter((id): id is string => !!id));
}

/**
 * Gathers the per-case signals behind the "needs attention" view.
 *
 * The cases passed in were already loaded through the viewer's RLS, so every
 * id here is one the viewer may see. The admin client is used only to derive
 * yes/no flags for those ids (open task, recent activity) — an advisor's own
 * RLS on tasks/comments would otherwise hide a colleague's activity and
 * wrongly mark a busy case as untouched. No row content leaves this function.
 * A failed read degrades to "no signal" (logged), so the dashboard renders.
 */
async function getAttentionSignals(
  ids: ReadonlyArray<string>,
  now: Date,
): Promise<AttentionSignals> {
  const admin = createAdminClient();
  const since = untouchedCutoff(now).toISOString();
  const list = [...ids];

  const [openTasks, movedTasks, comments, docs, emails] = await Promise.all([
    admin.from('tasks').select('case_id').in('case_id', list).in('status', ['pending', 'in_progress']).is('deleted_at', null),
    admin.from('tasks').select('case_id').in('case_id', list).gte('updated_at', since),
    admin.from('case_comments').select('case_id').in('case_id', list).gte('created_at', since),
    admin.from('documents').select('case_id').in('case_id', list).gte('created_at', since),
    admin.from('client_email_log').select('case_id').in('case_id', list).gte('created_at', since),
  ]);
  for (const [name, r] of Object.entries({ openTasks, movedTasks, comments, docs, emails })) {
    if (r.error) console.error('[getAttentionSignals] read failed', { name, code: r.error.code });
  }

  return {
    openTaskCaseIds: idSet(openTasks.data),
    touchedCaseIds: new Set([
      ...idSet(movedTasks.data),
      ...idSet(comments.data),
      ...idSet(docs.data),
      ...idSet(emails.data),
    ]),
  };
}

/**
 * The "needs attention" set: case id → its reasons, for listed cases only
 * (a case absent from the record is not shown in the view).
 */
export async function getAttentionReasons(
  cases: ReadonlyArray<CaseWithRelations>,
  now = new Date(),
): Promise<Record<string, AttentionReason[]>> {
  if (cases.length === 0) return {};
  const signals = await getAttentionSignals(
    cases.map((c) => c.id),
    now,
  );
  const out: Record<string, AttentionReason[]> = {};
  for (const c of cases) {
    const exempt = isTargetDateExemptStatusKey(c.status?.key);
    const reasons = attentionReasonsFor({ ...c, targetDateExempt: exempt }, signals, now);
    if (reasons.length > 0) out[c.id] = reasons;
  }
  return out;
}
