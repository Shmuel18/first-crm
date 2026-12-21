import type { DriveSyncResponse } from '../domain/drive-sync-result';

/**
 * Client side of /api/documents/sync. A plain fetch on purpose: unlike a
 * Server Action it does not occupy the router's action queue, so navigating
 * away mid-sync is instant (the server finishes the pass regardless). A
 * request that fails to land is reported as 'network', like callAction did.
 */
export async function requestDriveSync(caseId: string, force: boolean): Promise<DriveSyncResponse> {
  const qs = new URLSearchParams({ case: caseId, mode: force ? 'forced' : 'auto' });
  try {
    const res = await fetch(`/api/documents/sync?${qs.toString()}`, {
      method: 'POST',
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`sync ${res.status}`);
    // Our own route's typed JSON body (drive-sync-runner results).
    return (await res.json()) as DriveSyncResponse;
  } catch (err) {
    console.error('[requestDriveSync] failed', err);
    return { ok: false, changed: false, error: 'network' };
  }
}
