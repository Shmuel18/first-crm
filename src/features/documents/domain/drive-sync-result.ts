/**
 * Wire shapes of /api/documents/sync (see services/drive-sync-runner.ts).
 * `changed` tells the client to refresh the documents view — the route can't
 * push a re-rendered tree the way a Server Action's `refresh()` could.
 */
export type ForcedDriveSyncResult =
  | {
      ok: true;
      changed: boolean;
      imported: number;
      updated: number;
      skipped: number;
      deleted: number;
      pushed: number;
    }
  | {
      ok: false;
      changed: boolean;
      error:
        | 'unauthorized'
        | 'not_connected'
        | 'case_not_found'
        | 'no_folder'
        | 'rate_limited'
        | 'unknown';
    };

export type AutoDriveSyncResult =
  | { ok: true; changed: boolean }
  | { ok: false; changed: boolean; error: 'unauthorized' | 'not_connected' | 'unknown' };

/** What the client sees: either route answer, or a request that never landed. */
export type DriveSyncResponse =
  | ForcedDriveSyncResult
  | AutoDriveSyncResult
  | { ok: false; changed: false; error: 'network' };
