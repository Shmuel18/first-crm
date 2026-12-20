import { createClient } from '@/lib/supabase/server';

/**
 * status_id of every active (non-archived) case the caller can see — the
 * dashboard stage tiles count these. Separate from the table's fetch on
 * purpose: the tiles must not shrink when the table is filtered. Runs under
 * the caller's RLS, so an advisor counts only their own cases.
 */
export async function listActiveCaseStatusIds(): Promise<Array<{ status_id: string | null }>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('cases')
    .select('status_id')
    .is('deleted_at', null)
    .eq('is_archived', false);
  if (error) {
    console.error('[listActiveCaseStatusIds] read failed', { code: error.code });
    return [];
  }
  return data ?? [];
}
