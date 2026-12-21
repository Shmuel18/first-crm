import { revalidatePath } from 'next/cache';

import { z } from 'zod';

import {
  autoSyncIfStale,
  syncDriveDocumentsForCase,
} from '@/features/integrations/services/drive-document-sync';
import { FORCED_SYNC_RATE_LIMIT_WINDOW_SECONDS } from '@/features/integrations/domain/drive-sync-types';
import { userCanEditCase, userHasPermissions } from '@/lib/auth/permissions';
import { checkRateLimit } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';

import type { AutoDriveSyncResult, ForcedDriveSyncResult } from '../domain/drive-sync-result';

/*
 * Drive ⇄ documents reconciliation, served by /api/documents/sync (2026-12).
 * These used to be Server Actions, but a pending Server Action holds the App
 * Router's action queue: clicking away from the documents screen mid-sync
 * waited for the whole serial Drive walk. A plain fetch to a route is outside
 * that queue, so leaving is instant and the sync still finishes on the server.
 * Same auth, rate limit and reconciliation semantics as before; the client
 * refreshes the view itself when `changed` is true.
 */

const CaseIdSchema = z.string().uuid();

async function authorizedSyncUserId(caseId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) return null;

  const permissions = await userHasPermissions('view_case_documents', 'upload_document');
  const allowed =
    permissions.view_case_documents === true &&
    permissions.upload_document === true &&
    (await userCanEditCase(caseId));
  return allowed ? userRes.user.id : null;
}

/**
 * Only the documents route. `/cases/[id]` deliberately NOT revalidated: the
 * case page renders no document-derived data, so busting it bought nothing.
 */
function invalidateDocumentViews(caseId: string): void {
  revalidatePath(`/cases/${caseId}/documents`);
}

type Counts = { imported: number; updated: number; deleted: number; pushed: number };
const hasChanges = (o: Counts): boolean =>
  o.imported > 0 || o.updated > 0 || o.deleted > 0 || o.pushed > 0;

/** Manual / returned-from-Drive pass: always walks Drive, rate-limited. */
export async function runForcedDriveSync(caseId: string): Promise<ForcedDriveSyncResult> {
  const parsed = CaseIdSchema.safeParse(caseId);
  if (!parsed.success) return { ok: false, changed: false, error: 'case_not_found' };

  const userId = await authorizedSyncUserId(parsed.data);
  if (!userId) return { ok: false, changed: false, error: 'unauthorized' };

  // Drive sync hits Google API quotas and runs an N+1 over folder contents.
  // 1 per 30s per (user, case) is far more than legitimate use needs.
  const allowed = await checkRateLimit({
    action: 'sync_drive_documents',
    subject: `user:${userId}:case:${parsed.data}`,
    max: 1,
    windowSeconds: FORCED_SYNC_RATE_LIMIT_WINDOW_SECONDS,
    failMode: 'closed',
  });
  if (!allowed) return { ok: false, changed: false, error: 'rate_limited' };

  const out = await syncDriveDocumentsForCase(parsed.data, {
    // System reconciliation, not a discretionary UI delete: the service-only
    // detach RPC makes Drive exact even for editors without delete_document.
    deleteVanishedFiles: true,
  });
  if (!out.ok) {
    // Drive and the DB can't share a transaction: an early import may have
    // landed before a later fail-closed check. Show that truthful partial state.
    const changed = out.changed === true;
    if (changed) invalidateDocumentViews(parsed.data);
    if (out.message) console.error('[syncDriveDocuments]', out.reason, out.message);
    return { ok: false, changed, error: out.reason === 'error' ? 'unknown' : out.reason };
  }

  // A no-op sync re-renders nothing; skipping the revalidate keeps the
  // router's prefetch cache intact (the common case).
  const changed = hasChanges(out);
  if (changed) invalidateDocumentViews(parsed.data);
  return {
    ok: true,
    changed,
    imported: out.imported,
    updated: out.updated,
    skipped: out.skipped,
    deleted: out.deleted,
    pushed: out.pushed,
  };
}

/** On-open freshness pass: a no-op when the last sync is under 3 minutes old. */
export async function runAutoDriveSync(caseId: string): Promise<AutoDriveSyncResult> {
  const parsed = CaseIdSchema.safeParse(caseId);
  if (!parsed.success) return { ok: false, changed: false, error: 'unknown' };
  if (!(await authorizedSyncUserId(parsed.data))) {
    return { ok: false, changed: false, error: 'unauthorized' };
  }

  const out = await autoSyncIfStale(parsed.data, { deleteVanishedFiles: true });
  if (!out) return { ok: true, changed: false };
  if (!out.ok) {
    const changed = out.changed === true;
    if (changed) invalidateDocumentViews(parsed.data);
    if (out.message) console.error('[autoSyncDriveDocuments]', out.reason, out.message);
    return {
      ok: false,
      changed,
      error: out.reason === 'not_connected' ? 'not_connected' : 'unknown',
    };
  }

  const changed = hasChanges(out);
  if (changed) invalidateDocumentViews(parsed.data);
  return { ok: true, changed };
}
