'use server';

import { z } from 'zod';

import { checkRateLimit } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';

import { buildClickToCallUrl } from '../domain/click-to-call';
import { getOwnDialSecret } from '../services/dial-links.service';

const Schema = z.object({ phone: z.string().min(1).max(40) });

export type DialFromDeskPhoneResult =
  | { ok: true }
  | {
      ok: false;
      error: 'unauthorized' | 'invalid_phone' | 'not_configured' | 'rate_limited' | 'pbx_failed';
    };

/**
 * Makes the signed-in user's desk phone dial `phone` (ClickCall click2call,
 * auto-answer on speaker). Called from the server so the extension secret
 * never reaches the browser — and the URL (which holds it) is never logged.
 */
export async function dialFromDeskPhoneAction(phone: string): Promise<DialFromDeskPhoneResult> {
  const parsed = Schema.safeParse({ phone });
  if (!parsed.success) return { ok: false, error: 'invalid_phone' };
  const { data: auth } = await (await createClient()).auth.getUser();
  if (!auth.user) return { ok: false, error: 'unauthorized' };

  const allowed = await checkRateLimit({
    action: 'desk_phone_dial',
    subject: `user:${auth.user.id}`,
    max: 30,
    windowSeconds: 600,
  });
  if (!allowed) return { ok: false, error: 'rate_limited' };

  const secret = await getOwnDialSecret(auth.user.id);
  if (!secret) return { ok: false, error: 'not_configured' };
  const url = buildClickToCallUrl(secret, parsed.data.phone);
  if (!url) return { ok: false, error: 'invalid_phone' };

  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) return { ok: true };
    console.error('[dialFromDeskPhone] ClickCall refused', { status: res.status });
  } catch (err) {
    console.error('[dialFromDeskPhone] ClickCall unreachable', { name: err instanceof Error ? err.name : 'unknown' });
  }
  return { ok: false, error: 'pbx_failed' };
}
