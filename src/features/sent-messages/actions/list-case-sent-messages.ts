'use server';

import { z } from 'zod';

import { getCurrentUser } from '@/lib/auth/permissions';

import { listSentMessages } from '../services/sent-messages.service';
import type { SentMessagesData } from '../types';

const Schema = z.object({ caseId: z.uuid() });

export type ListCaseSentMessagesResult =
  | { ok: true; data: SentMessagesData }
  | { ok: false; error: 'validation' | 'unauthorized' };

/**
 * Messages sent in one case, for the action-bar "emails" dialog. Same rule as
 * the outgoing-messages screen: the owner sees all, everyone else their own;
 * RLS on client_email_log keeps it to cases the user can see.
 */
export async function listCaseSentMessagesAction(
  caseId: string,
): Promise<ListCaseSentMessagesResult> {
  const parsed = Schema.safeParse({ caseId });
  if (!parsed.success) return { ok: false, error: 'validation' };
  if (!(await getCurrentUser())) return { ok: false, error: 'unauthorized' };
  return { ok: true, data: await listSentMessages({ caseId: parsed.data.caseId }) };
}
