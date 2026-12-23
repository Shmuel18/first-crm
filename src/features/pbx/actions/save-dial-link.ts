'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { isCurrentUserOwner } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

import { parseClickToCallLink } from '../domain/click-to-call';
import { saveDialLink } from '../services/dial-links.service';

const Schema = z.object({
  userId: z.uuid(),
  extension: z.string().trim().regex(/^[0-9]{1,6}$/),
  link: z.string().min(1).max(600),
});

export type SaveDialLinkResult =
  | { ok: true }
  | { ok: false; error: 'validation' | 'invalid_link' | 'unauthorized' | 'unknown' };

/** Owner sets an employee's desk-phone dial link (mig 267). */
export async function saveDialLinkAction(input: {
  userId: string;
  extension: string;
  link: string;
}): Promise<SaveDialLinkResult> {
  const parsed = Schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'validation' };
  if (!(await isCurrentUserOwner())) return { ok: false, error: 'unauthorized' };
  const secret = parseClickToCallLink(parsed.data.link);
  if (!secret) return { ok: false, error: 'invalid_link' };
  const { data: auth } = await (await createClient()).auth.getUser();
  if (!auth.user) return { ok: false, error: 'unauthorized' };
  const saved = await saveDialLink(parsed.data.userId, parsed.data.extension, secret, auth.user.id);
  if (!saved) return { ok: false, error: 'unknown' };
  revalidatePath('/calls');
  return { ok: true };
}
