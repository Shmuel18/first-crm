'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { isCurrentUserAdmin } from '@/lib/auth/permissions';

import { removeDialLink } from '../services/dial-links.service';

const Schema = z.object({ userId: z.uuid() });

export type RemoveDialLinkResult =
  | { ok: true }
  | { ok: false; error: 'validation' | 'unauthorized' | 'unknown' };

/** A manager removes an employee's desk-phone dial link. */
export async function removeDialLinkAction(userId: string): Promise<RemoveDialLinkResult> {
  const parsed = Schema.safeParse({ userId });
  if (!parsed.success) return { ok: false, error: 'validation' };
  // Managers set up desk phones (Kaufman's call, 2026-12-23) — narrower than
  // the owner-only calls screen: this touches no recordings or call log.
  if (!(await isCurrentUserAdmin())) return { ok: false, error: 'unauthorized' };
  if (!(await removeDialLink(parsed.data.userId))) return { ok: false, error: 'unknown' };
  revalidatePath('/calls');
  revalidatePath('/settings/desk-phones');
  return { ok: true };
}
