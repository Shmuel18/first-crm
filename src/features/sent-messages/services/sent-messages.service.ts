import type { SupabaseClient } from '@supabase/supabase-js';

import type { ClientEmailLogRow } from '@/features/case-activity/types';
import { resolveCaseLabels } from '@/features/notifications/services/case-label.service';
import { isCurrentUserOwner } from '@/lib/auth/permissions';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { formatPersonName } from '@/lib/utils/person-name';

import type { SentMessage, SentMessagesData } from '../types';

/** Newest-first cap. The office sends ~100 client messages a month, so this
 *  covers well over a year; the page says so when it is hit. */
export const MAX_SENT_MESSAGES = 1000;

const LOG_COLUMNS =
  'id, case_id, kind, channel, recipient_email, recipient_phone, subject, body, sent_by, created_at';

/**
 * Outgoing client messages (client_email_log, migs 163/254) for the
 * "הודעות יוצאות" settings page. Kaufman's rule: the OWNER sees everyone's,
 * everyone else only what they sent themselves — enforced here on the server
 * (RLS additionally limits rows to cases the viewer can see).
 */
export async function listSentMessages(
  opts: { caseId?: string } = {},
): Promise<SentMessagesData> {
  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  const userId = userRes.user?.id;
  if (!userId) return { messages: [], scope: 'own', truncated: false };

  const scope = (await isCurrentUserOwner()) ? 'all' : 'own';
  // client_email_log is reached untyped, as in client-email-log.service.
  const db = supabase as unknown as SupabaseClient;
  let query = db
    .from('client_email_log')
    .select(LOG_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(MAX_SENT_MESSAGES + 1);
  if (scope === 'own') query = query.eq('sent_by', userId);
  if (opts.caseId) query = query.eq('case_id', opts.caseId);
  const { data, error } = await query;
  if (error) {
    console.error('[sent-messages] list failed', { code: error.code });
    return { messages: [], scope, truncated: false };
  }

  const all = (data ?? []) as unknown as ClientEmailLogRow[];
  const rows = all.slice(0, MAX_SENT_MESSAGES);
  const admin = createAdminClient();
  const [labels, senders] = await Promise.all([
    resolveCaseLabels(
      admin,
      rows.map((r) => r.case_id),
    ),
    resolveSenderNames(admin, rows),
  ]);

  const messages: SentMessage[] = rows.map((r) => ({
    id: r.id,
    caseId: r.case_id,
    clientLabel: labels.get(r.case_id)?.short ?? '',
    kind: r.kind,
    channel: r.channel,
    recipient: r.recipient_email ?? r.recipient_phone,
    subject: r.subject,
    body: r.body,
    senderId: r.sent_by,
    senderName: (r.sent_by && senders.get(r.sent_by)) || null,
    createdAt: r.created_at,
  }));
  return { messages, scope, truncated: all.length > MAX_SENT_MESSAGES };
}

/** Admin client: profiles RLS is self-or-admin, and names are all we read. */
async function resolveSenderNames(
  admin: ReturnType<typeof createAdminClient>,
  rows: ReadonlyArray<ClientEmailLogRow>,
): Promise<Map<string, string>> {
  const ids = [...new Set(rows.map((r) => r.sent_by).filter((v): v is string => !!v))];
  const names = new Map<string, string>();
  if (ids.length === 0) return names;
  const { data } = await admin.from('profiles').select('id, first_name, last_name').in('id', ids);
  for (const p of data ?? []) {
    const name = formatPersonName(p.first_name, p.last_name);
    if (name) names.set(p.id, name);
  }
  return names;
}
