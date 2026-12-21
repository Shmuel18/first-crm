import { NextResponse } from 'next/server';

import { runAutoDriveSync, runForcedDriveSync } from '@/features/documents/services/drive-sync-runner';

/**
 * POST /api/documents/sync?case=<uuid>&mode=auto|forced — Drive reconciliation
 * for one case's documents screen. A route (not a Server Action) so a sync in
 * flight never holds the router's navigation queue. Auth, permissions and the
 * rate limit are enforced inside the runner; this only dispatches. Results are
 * always 200 + a typed body — the client branches on `ok`, never on status.
 */
export async function POST(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const caseId = url.searchParams.get('case') ?? '';
  const result =
    url.searchParams.get('mode') === 'forced'
      ? await runForcedDriveSync(caseId)
      : await runAutoDriveSync(caseId);
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
