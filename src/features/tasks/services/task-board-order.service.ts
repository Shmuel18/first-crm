import { createClient } from '@/lib/supabase/server';

/**
 * The current user's personal card order on the tasks board (migration 260).
 * Empty list = never arranged → default order. RLS is own-row, so this can
 * only ever return the caller's own list.
 */
export async function getMyTaskBoardOrder(): Promise<string[]> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return [];
  const { data, error } = await supabase
    .from('task_board_order')
    .select('task_ids')
    .eq('user_id', auth.user.id)
    .maybeSingle();
  if (error) {
    console.error('[tasks] board order read failed', { code: error.code });
    return [];
  }
  return data?.task_ids ?? [];
}
