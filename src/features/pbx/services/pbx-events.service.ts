import { createAdminClient } from '@/lib/supabase/admin';
import type { Json } from '@/types/database';

export type PbxEventInput = {
  method: string;
  query: Record<string, string>;
  contentType: string | null;
  bodyText: string | null;
  bodyParsed: unknown;
  sourceIp: string | null;
};

/**
 * Stores one PBX webhook exactly as received (migration 262). Service role
 * only — the table has RLS with no policies. Returns false on a failed write
 * (logged, without the payload: it holds caller phone numbers).
 */
export async function recordPbxEvent(e: PbxEventInput): Promise<boolean> {
  const admin = createAdminClient();
  const { error } = await admin.from('pbx_webhook_events').insert({
    method: e.method,
    query: e.query,
    content_type: e.contentType,
    body_text: e.bodyText,
    // JSON.parse output and form records are JSON-compatible by construction.
    body_parsed: (e.bodyParsed ?? null) as Json,
    source_ip: e.sourceIp,
  });
  if (error) {
    console.error('[recordPbxEvent] insert failed', { code: error.code });
    return false;
  }
  return true;
}
