'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { isCurrentUserOwner } from '@/lib/auth/permissions';

import { removeDialLink } from '../services/dial-links.service';

const Schema = z.object({ userId: z.uuid() });

export type RemoveDialLinkResult =
  | { ok: true }
  | { ok: false; error: 'validation' | 'unauthorized' | 'unknown' };

/** Owner removes an employee's desk-phone dial link. */
export async function removeDialLinkAction(userId: string): Promise<RemoveDialLinkResult> {
  const parsed = Schema.safeParse({ userId });
  if (!parsed.success) return { ok: false, error: 'validation' };
  if (!(await isCurrentUserOwner())) return { ok: false, error: 'unauthorized' };
  if (!(await removeDialLink(parsed.data.userId))) return { ok: false, error: 'unknown' };
  revalidatePath('/calls');
  return { ok: true };
}
