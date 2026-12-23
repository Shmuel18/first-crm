import 'server-only';

import { env } from '@/lib/env';
import { decryptWithKey, encryptWithKey, encryptWithKeyV2 } from '@/lib/crypto/secrets';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { safeDbError } from '@/lib/supabase/db-error-log';

/**
 * pbx_dial_links (mig 267) has RLS on and NO policies — only the service role
 * touches it. Every caller here has already done its own auth check (owner for
 * the settings, the signed-in user for their own dial). The extension secret
 * is encrypted like the Google tokens and never leaves the server.
 */
export type DialLinkStatus = { userId: string; extension: string };

function encrypt(secret: string): string {
  return env.INTEGRATION_ENCRYPTION_SALT_V2
    ? encryptWithKeyV2(secret, env.INTEGRATION_ENCRYPTION_KEY, env.INTEGRATION_ENCRYPTION_SALT_V2)
    : encryptWithKey(secret, env.INTEGRATION_ENCRYPTION_KEY);
}

/** Who has a desk phone set up, and on which extension (no secrets). */
export async function listDialLinkStatus(): Promise<DialLinkStatus[]> {
  const { data, error } = await createAdminClient().from('pbx_dial_links').select('user_id, extension');
  if (error) {
    console.error('[dial-links] list failed', safeDbError(error));
    return [];
  }
  return data.map((r) => ({ userId: r.user_id, extension: r.extension }));
}

export async function saveDialLink(userId: string, extension: string, secret: string, by: string): Promise<boolean> {
  const { error } = await createAdminClient()
    .from('pbx_dial_links')
    .upsert({ user_id: userId, extension, secret_enc: encrypt(secret), updated_by: by, updated_at: new Date().toISOString() });
  if (error) console.error('[dial-links] save failed', safeDbError(error));
  return !error;
}

export async function removeDialLink(userId: string): Promise<boolean> {
  const { error } = await createAdminClient().from('pbx_dial_links').delete().eq('user_id', userId);
  if (error) console.error('[dial-links] remove failed', safeDbError(error));
  return !error;
}

/** The user's own decrypted extension secret, or null when none is set. */
export async function getOwnDialSecret(userId: string): Promise<string | null> {
  const { data, error } = await createAdminClient()
    .from('pbx_dial_links')
    .select('secret_enc')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) console.error('[dial-links] read failed', safeDbError(error));
  if (!data) return null;
  return decryptWithKey(data.secret_enc, env.INTEGRATION_ENCRYPTION_KEY, {
    strict: true,
    saltV2: env.INTEGRATION_ENCRYPTION_SALT_V2,
  });
}

/** Does the signed-in user have a desk phone? (drives the dial buttons) */
export async function currentUserHasDeskPhone(): Promise<boolean> {
  const { data, error } = await (await createClient()).rpc('has_desk_phone');
  if (error) console.error('[dial-links] has_desk_phone failed', safeDbError(error));
  return data === true;
}
