import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Open (pending / in-progress) task count per assignee, for the dashboard
 * employee tiles. `onlyUserId` limits it to one person (a regular employee
 * sees only their own tile); managers pass null to get everyone. Admin client
 * because only ids are counted — no task content leaves here — and the caller
 * decides who may see whose count. A failed read logs and yields {}.
 */
export async function getOpenTaskCounts(onlyUserId: string | null): Promise<Record<string, number>> {
  const admin = createAdminClient();
  let q = admin
    .from('tasks')
    .select('assigned_to')
    .in('status', ['pending', 'in_progress'])
    .is('deleted_at', null);
  if (onlyUserId) q = q.eq('assigned_to', onlyUserId);
  const { data, error } = await q;
  if (error) {
    console.error('[getOpenTaskCounts] read failed', { code: error.code });
    return {};
  }
  const out: Record<string, number> = {};
  for (const r of data ?? []) if (r.assigned_to) out[r.assigned_to] = (out[r.assigned_to] ?? 0) + 1;
  return out;
}
