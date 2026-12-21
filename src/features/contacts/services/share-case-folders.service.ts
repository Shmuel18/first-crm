import { readCaseDriveSubfolderIds } from '@/features/documents/domain/drive-folder-tree';
import { getDriveClientIfConnected } from '@/features/integrations/services/drive-case-uploader';
import { createAdminClient } from '@/lib/supabase/admin';

/** Which case folders an appraiser gets (Spitzer, 2026-12-21). */
const APPRAISER_FOLDERS = ['identity', 'insurance_collateral'] as const;

export type ShareFoldersOutcome =
  | { ok: true; links: string[] }
  | { ok: false; error: 'no_drive' | 'no_folders' | 'failed' };

/**
 * Share the case's ID + collateral Drive folders read-only with the
 * appraiser's address and return their links for the email body. Called after
 * the action checked the user may edit the case.
 */
export async function shareAppraiserFolders(caseId: string, email: string): Promise<ShareFoldersOutcome> {
  const client = await getDriveClientIfConnected();
  if (!client) return { ok: false, error: 'no_drive' };
  const admin = createAdminClient();
  const { data } = await admin.from('cases').select('metadata').eq('id', caseId).maybeSingle();
  const ids = readCaseDriveSubfolderIds(data?.metadata ?? null);
  const folderIds = APPRAISER_FOLDERS.flatMap((k) => (ids[k] ? [ids[k]] : []));
  if (folderIds.length === 0) return { ok: false, error: 'no_folders' };
  try {
    for (const id of folderIds) await client.shareWithReader(id, email);
    return { ok: true, links: folderIds.map((id) => `https://drive.google.com/drive/folders/${id}`) };
  } catch (err) {
    console.error('[shareAppraiserFolders] failed', err instanceof Error ? err.message : 'unknown');
    return { ok: false, error: 'failed' };
  }
}
