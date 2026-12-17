'use server';

import { z } from 'zod';

import { createClient } from '@/lib/supabase/server';

import { MAX_BOARD_ORDER } from '../domain/board-order';

type Result = { ok: true } | { ok: false; error: 'unauthorized' | 'validation' | 'unknown' };

const SaveTaskBoardOrderSchema = z.array(z.uuid()).max(MAX_BOARD_ORDER);

/**
 * Save the caller's personal card order on the tasks board (mig 260).
 * Own row only (RLS). No revalidatePath: the board already shows the new
 * order optimistically, and the order is nobody else's business.
 */
export async function saveTaskBoardOrderAction(taskIds: string[]): Promise<Result> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: 'unauthorized' };

  const parsed = SaveTaskBoardOrderSchema.safeParse(taskIds);
  if (!parsed.success) return { ok: false, error: 'validation' };

  const { error } = await supabase
    .from('task_board_order')
    .upsert({ user_id: auth.user.id, task_ids: parsed.data }, { onConflict: 'user_id' });
  if (error) {
    console.error('[tasks] board order save failed', { code: error.code });
    return { ok: false, error: 'unknown' };
  }
  return { ok: true };
}
