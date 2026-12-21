'use server';

import { z } from 'zod';

import { getCurrentUser, userCanEditCase } from '@/lib/auth/permissions';
import { checkRateLimit } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';

import { shareAppraiserFolders } from '../services/share-case-folders.service';

const Schema = z.object({ caseId: z.uuid(), contactId: z.uuid() });

export type ShareCaseFoldersResult =
  | { ok: true; links: string[] }
  | { ok: false; error: 'validation' | 'unauthorized' | 'no_email' | 'no_drive' | 'no_folders' | 'rate_limited' | 'failed' };

/**
 * "Send to appraiser" by email also opens the case's ID + collateral Drive
 * folders to that appraiser (read-only). The address comes from the saved
 * contact (never from the client), and only an appraiser contact qualifies.
 */
export async function shareCaseFoldersWithContactAction(
  caseId: string,
  contactId: string,
): Promise<ShareCaseFoldersResult> {
  const parsed = Schema.safeParse({ caseId, contactId });
  if (!parsed.success) return { ok: false, error: 'validation' };
  const user = await getCurrentUser();
  if (!user || !(await userCanEditCase(parsed.data.caseId))) return { ok: false, error: 'unauthorized' };

  const allowed = await checkRateLimit({
    action: 'share-case-folders',
    subject: `user:${user.id}`,
    max: 20,
    windowSeconds: 3600,
  });
  if (!allowed) return { ok: false, error: 'rate_limited' };

  const supabase = await createClient();
  const { data: contact } = await supabase
    .from('professional_contacts')
    .select('kind, email')
    .eq('id', parsed.data.contactId)
    .maybeSingle();
  if (!contact || contact.kind !== 'appraiser') return { ok: false, error: 'unauthorized' };
  if (!contact.email?.trim()) return { ok: false, error: 'no_email' };

  return shareAppraiserFolders(parsed.data.caseId, contact.email.trim());
}
