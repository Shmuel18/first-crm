import { timingSafeEqual } from 'node:crypto';

import { NextResponse } from 'next/server';

import {
  MAX_PBX_BODY_BYTES,
  parsePbxBody,
  queryWithoutSecret,
} from '@/features/pbx/domain/pbx-event';
import { parsePbxCallEvent } from '@/features/pbx/domain/pbx-call-event';
import { applyPbxCallEvent } from '@/features/pbx/services/pbx-calls.service';
import { followUpEndedCall } from '@/features/pbx/services/pbx-followup.service';
import { recordPbxEvent } from '@/features/pbx/services/pbx-events.service';
import { env } from '@/lib/env';

/**
 * Inbound webhook from the office PBX (ClickCall / Telclick). Every request is
 * stored as-is (migration 262); a call event is then merged into its
 * pbx_calls row (migration 263), which feeds the leads screen and the client
 * page. No cookie session —
 * the PBX proves itself with PBX_WEBHOOK_SECRET, sent as `?token=` (PBX
 * consoles usually only take a URL) or an `x-pbx-token` header. GET and POST
 * are both accepted because PBX webhook settings vary.
 */
function authorized(request: Request, url: URL): boolean {
  const secret = env.PBX_WEBHOOK_SECRET;
  if (!secret) return false;
  const given = url.searchParams.get('token') ?? request.headers.get('x-pbx-token') ?? '';
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(request: Request): Promise<Response> {
  if (!env.PBX_WEBHOOK_SECRET) {
    return NextResponse.json({ ok: false, error: 'not_configured' }, { status: 503 });
  }
  const url = new URL(request.url);
  if (!authorized(request, url)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }

  const bodyText = request.method === 'GET' ? '' : await request.text();
  if (Buffer.byteLength(bodyText) > MAX_PBX_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: 'too_large' }, { status: 413 });
  }
  const contentType = request.headers.get('content-type');
  const bodyParsed = parsePbxBody(contentType, bodyText);
  const saved = await recordPbxEvent({
    method: request.method,
    query: queryWithoutSecret(url.searchParams),
    contentType,
    bodyText: bodyText || null,
    bodyParsed,
    sourceIp: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
  });
  // The raw row is the source of truth: a failed merge is logged, not
  // retried by the PBX — the call can be rebuilt by replaying raw events.
  const callEvent = saved ? parsePbxCallEvent(bodyParsed) : null;
  if (callEvent) {
    await applyPbxCallEvent(callEvent, new Date());
    // Bell / call-back task / auto-close (mig 264) — after the merge, which
    // the missed-call count reads.
    await followUpEndedCall(callEvent);
  }
  // 500 on a failed write so the PBX (if it retries) sends it again.
  return saved
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ ok: false, error: 'store_failed' }, { status: 500 });
}

export const GET = handle;
export const POST = handle;
